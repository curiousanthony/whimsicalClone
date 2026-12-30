import { expect, test, type Page } from "@playwright/test";

type RingWindow = Window & { foldRings?: { x: number; y: number; r: number }[] };

async function createMap(page: Page) {
  // Record which fold rings each frame actually draws, including at very small zoom levels.
  await page.addInitScript(() => {
    const w = window as RingWindow;
    w.foldRings = [];
    const proto = CanvasRenderingContext2D.prototype;
    const fillRect = proto.fillRect;
    const arc = proto.arc;
    proto.fillRect = function (...args: Parameters<CanvasRenderingContext2D["fillRect"]>) {
      if (this.canvas.dataset.testid === "board-canvas") w.foldRings = [];
      fillRect.apply(this, args);
    };
    proto.arc = function (...args: Parameters<CanvasRenderingContext2D["arc"]>) {
      const [x, y, r, start, end] = args;
      if (this.canvas.dataset.testid === "board-canvas" && start === 0 && end === Math.PI * 2)
        w.foldRings!.push({ x, y, r });
      arc.apply(this, args);
    };
  });
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.keyboard.press("m");
  await page.mouse.click(220, 400);
  await page.keyboard.type("Root");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Upper");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Upper one");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Deep");
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter"); // enter edit on Upper
  await page.keyboard.press("Enter"); // create sibling Lower
  await page.keyboard.type("Lower");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Lower one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Lower two");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.mouse.click(1100, 150);
  await expect
    .poll(async () => (await state(page)).map((n) => n.text).sort())
    .toEqual(["Deep", "Lower", "Lower one", "Lower two", "Root", "Upper", "Upper one"]);
}

const state = (page: Page) =>
  page.evaluate(() =>
    window.__wc!.scene.ordered().flatMap((e) =>
      e.type === "mindnode"
        ? [
            {
              id: e.id,
              parentId: e.parentId,
              text: e.text,
              collapsed: e.collapsed,
              hidden: e.hidden,
              hiddenCount: e.hiddenCount ?? 0,
            },
          ]
        : [],
    ),
  );

const nodeState = async (page: Page, text: string) => (await state(page)).find((n) => n.text === text)!;

async function points(page: Page, text: string, zoom?: number) {
  return page.evaluate(
    ({ text, zoom }) => {
      const e = window.__wc!;
      const n = e.scene.ordered().find((el) => el.type === "mindnode" && el.text === text)!;
      if (n.type !== "mindnode") throw new Error("Not a mind map node");
      const r = n.collapsed ? 8 : 5.5;
      const mid = n.y + n.h / 2;
      if (zoom !== undefined) {
        e.scene.setSelection([]);
        e.setCamera({ zoom, ox: 500 - (n.x + n.w) * zoom, oy: 400 - mid * zoom });
      }
      const c = e.camera;
      const rect = document.querySelector('[data-testid="board-canvas"]')!.getBoundingClientRect();
      const at = (x: number, y: number) => ({
        x: rect.left + c.ox + x * c.zoom,
        y: rect.top + c.oy + y * c.zoom,
      });
      return {
        id: n.id,
        label: at(n.x + n.w / 2, mid),
        gap: at(n.x + n.w + 6, mid - 6),
        dot: at(n.x + n.w + 10 + r, mid),
        r,
        zoom: c.zoom,
      };
    },
    { text, zoom },
  );
}

async function ringVisible(page: Page, text: string) {
  return page.evaluate(async (text) => {
    const e = window.__wc!;
    const n = e.scene.ordered().find((el) => el.type === "mindnode" && el.text === text)!;
    if (n.type !== "mindnode" || n.collapsed) return false;
    e.setCamera(e.camera);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const c = e.camera;
    const x = c.ox + (n.x + n.w + 15.5) * c.zoom;
    const y = c.oy + (n.y + n.h / 2) * c.zoom;
    return ((window as RingWindow).foldRings ?? []).some(
      (ring) =>
        Math.abs(ring.x - x) < 0.1 && Math.abs(ring.y - y) < 0.1 && Math.abs(ring.r - 5.5 * c.zoom) < 0.1,
    );
  }, text);
}

const hover = (page: Page) => page.evaluate(() => window.__wc!.hoverId);
const cursor = (page: Page) =>
  page.getByTestId("board-canvas").evaluate((el) => getComputedStyle(el.parentElement!).cursor);

test("moves from a mind map label across the gap to collapse and expand branches", async ({ page }) => {
  await createMap(page);
  for (const [text, zoom] of [
    ["Upper", 1],
    ["Lower", 0.5],
    ["Upper one", 2],
    ["Root", 1],
    ["Lower", 0.25],
  ] as const) {
    const p = await points(page, text, zoom);
    await page.mouse.move(1150, 120);
    await expect.poll(() => ringVisible(page, text)).toBe(false);

    await page.mouse.move(p.label.x, p.label.y);
    await expect.poll(() => ringVisible(page, text)).toBe(true);
    await page.mouse.move(p.gap.x, p.gap.y, { steps: 12 });
    expect(await hover(page)).toBe(p.id);
    expect(await ringVisible(page, text)).toBe(true);
    await page.mouse.move(p.dot.x, p.dot.y, { steps: 12 });
    expect(await hover(page)).toBe(p.id);
    expect(await ringVisible(page, text)).toBe(true);
    expect(await cursor(page)).toBe("pointer");

    // Click slightly above the centre, outside the drawn ring at normal and low zoom.
    const offset = zoom <= 1 ? Math.max(p.r * zoom + 3.5, 8) : 0;
    if (zoom === 0.25) await page.mouse.move(p.dot.x, p.dot.y);
    else await page.mouse.move(p.dot.x, p.dot.y - offset);
    expect(await cursor(page)).toBe("pointer");
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await nodeState(page, text)).collapsed).toBe(true);
    const collapsed = await nodeState(page, text);
    const expected = { Root: 6, Upper: 2, Lower: 2, "Upper one": 1 }[text];
    expect(collapsed.hiddenCount).toBe(expected);
    expect((await state(page)).filter((n) => n.hidden)).toHaveLength(expected);

    await page.mouse.move(1150, 120);
    expect(await hover(page)).toBeNull();
    expect(await cursor(page)).toBe("default");

    const closed = await points(page, text);
    await page.mouse.move(closed.label.x, closed.label.y);
    await page.mouse.move(closed.dot.x, closed.dot.y, { steps: 10 });
    expect(await cursor(page)).toBe("pointer");
    await page.mouse.click(closed.dot.x, closed.dot.y);
    await expect.poll(async () => (await nodeState(page, text)).collapsed).toBe(false);
    expect((await state(page)).filter((n) => n.hidden)).toHaveLength(0);
  }
});

test("mind map collapse supports undo, redo, keyboard shortcuts and double-clicking", async ({ page }) => {
  await createMap(page);
  const p = await points(page, "Upper", 1);
  await page.mouse.move(p.label.x, p.label.y);
  await page.mouse.move(p.dot.x, p.dot.y, { steps: 10 });
  await page.mouse.click(p.dot.x, p.dot.y);
  expect((await nodeState(page, "Upper")).collapsed).toBe(true);

  await page.keyboard.press("Control+z");
  expect((await nodeState(page, "Upper")).collapsed).toBe(false);
  await page.keyboard.press("Control+Shift+z");
  expect((await nodeState(page, "Upper")).collapsed).toBe(true);

  await page.mouse.click(p.label.x, p.label.y);
  await page.keyboard.press("Control+/");
  expect((await nodeState(page, "Upper")).collapsed).toBe(false);
  await page.keyboard.press("Control+/");
  expect((await nodeState(page, "Upper")).collapsed).toBe(true);
  await page.keyboard.press("ArrowRight");
  expect((await nodeState(page, "Upper")).collapsed).toBe(false);

  await page.mouse.click(1100, 150);
  await page.mouse.move(p.label.x, p.label.y);
  await page.mouse.move(p.dot.x, p.dot.y, { steps: 10 });
  await page.mouse.dblclick(p.dot.x, p.dot.y);
  expect((await nodeState(page, "Upper")).collapsed).toBe(false);
  expect(await page.evaluate(() => window.__wc!.scene.size)).toBe(7);
  expect(await page.evaluate(() => window.__wc!.editingId)).toBeNull();

  // Leaving the browser's canvas clears the hover ring.
  await page.mouse.move(p.label.x, p.label.y);
  expect(await hover(page)).toBe(p.id);
  await page.mouse.move(1100, 150);
  expect(await hover(page)).toBeNull();
});
