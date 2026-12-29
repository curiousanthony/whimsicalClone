import { expect, test, type Page } from "@playwright/test";
import type { ConnectorElement, Side } from "../src/lib/canvas/types";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
}

async function add(page: Page, x: number, y: number, text: string): Promise<string> {
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
  await page.mouse.click(x, y);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press("Escape");
  return page.evaluate(() => [...window.__wc!.scene.selection][0]!);
}

async function point(page: Page, id: string, side?: Side) {
  return page.evaluate(
    ({ id, side }) => {
      const e = window.__wc!;
      const el = e.scene.get(id)!;
      let x = el.x + el.w / 2;
      let y = el.y + el.h / 2;
      if (side === "top") y = el.y;
      if (side === "bottom") y = el.y + el.h;
      if (side === "left") x = el.x;
      if (side === "right") x = el.x + el.w;
      const d = { top: [0, -4], right: [4, 0], bottom: [0, 4], left: [-4, 0] };
      const offset = side ? d[side] : [0, 0];
      return {
        x: x * e.camera.zoom + e.camera.ox + offset[0]!,
        y: y * e.camera.zoom + e.camera.oy + offset[1]!,
      };
    },
    { id, side },
  );
}

async function hover(page: Page, id: string, side: Side) {
  const centre = await point(page, id);
  await page.mouse.move(centre.x, centre.y);
  await page.mouse.click(centre.x, centre.y);
  const p = await point(page, id, side);
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await expect.poll(() => page.evaluate(() => window.__wc!.hoverDot)).toBe(side);
  return p;
}

const preview = (page: Page) =>
  page.evaluate(() => {
    const p = window.__wc!.quickAddPreview();
    return p
      ? {
          target: p.target?.id ?? null,
          ghost: p.ghost ? { x: p.ghost.x, y: p.ghost.y } : null,
          connector: p.connector,
        }
      : null;
  });

const board = (page: Page) =>
  page.evaluate(() => {
    const els = window.__wc!.scene.ordered();
    return {
      shapes: els.filter((e) => e.type === "shape"),
      connectors: els.filter((e): e is ConnectorElement => e.type === "connector"),
      selection: [...window.__wc!.scene.selection],
    };
  });

const directions = {
  top: { x: 640, y: 460, dx: 0, dy: -192, opposite: "bottom" },
  right: { x: 460, y: 400, dx: 300, dy: 0, opposite: "left" },
  bottom: { x: 640, y: 280, dx: 0, dy: 192, opposite: "top" },
  left: { x: 760, y: 400, dx: -300, dy: 0, opposite: "right" },
} as const;

for (const side of ["top", "right", "bottom", "left"] as const) {
  const d = directions[side];

  test(`${side}: hover previews and click connects to the existing shape, with one-step undo`, async ({
    page,
  }) => {
    await newBoard(page);
    const t = await add(page, d.x + d.dx, d.y + d.dy, "Existing");
    const s = await add(page, d.x, d.y, "Source");
    const p = await hover(page, s, side);
    const pv = (await preview(page))!;
    expect(pv.target).toBe(t);
    expect(pv.ghost).toBeNull();
    expect(pv.connector.start).toMatchObject({ id: s, side });
    expect(pv.connector.end).toMatchObject({ id: t, side: d.opposite });
    expect(pv.connector.points).toHaveLength(2);

    await page.mouse.click(p.x, p.y);
    const after = await board(page);
    expect(after.shapes).toHaveLength(2);
    expect(after.connectors).toHaveLength(1);
    expect(after.connectors[0]!.start).toEqual(pv.connector.start);
    expect(after.connectors[0]!.end).toEqual(pv.connector.end);
    expect(after.connectors[0]!.points).toEqual(pv.connector.points);
    expect(after.selection).toEqual([s]);
    await expect(page.getByTestId("text-editor")).toHaveCount(0);
    expect((after.shapes.find((e) => e.id === t) as { text?: string }).text).toBe("Existing");

    await page.keyboard.press("Control+z");
    expect((await board(page)).connectors).toHaveLength(0);
    expect((await board(page)).shapes).toHaveLength(2);
    await page.keyboard.press("Control+Shift+z");
    expect((await board(page)).connectors).toHaveLength(1);
  });

  test(`${side}: dragging the handle connects to the existing shape`, async ({ page }) => {
    await newBoard(page);
    const t = await add(page, d.x + d.dx, d.y + d.dy, "Existing");
    const s = await add(page, d.x, d.y, "Source");
    const p = await hover(page, s, side);
    await page.mouse.down();
    await page.mouse.move(p.x + Math.sign(d.dx) * 30, p.y + Math.sign(d.dy) * 30, { steps: 6 });
    expect(await page.evaluate(() => window.__wc!.targetId)).toBe(t);
    await page.mouse.up();
    const after = await board(page);
    expect(after.shapes).toHaveLength(2);
    expect(after.connectors).toHaveLength(1);
    expect(after.connectors[0]!.end).toMatchObject({ id: t, side: d.opposite });
    await expect(page.getByTestId("text-editor")).toHaveCount(0);
    await page.keyboard.press("Control+z");
    expect((await board(page)).connectors).toHaveLength(0);
  });
}

test("an empty side still creates a new shape and starts editing it", async ({ page }) => {
  await newBoard(page);
  const s = await add(page, 400, 400, "Start");
  const p = await hover(page, s, "right");
  const pv = (await preview(page))!;
  expect(pv.target).toBeNull();
  expect(pv.ghost).not.toBeNull();
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.type("New step");
  await page.keyboard.press("Escape");
  const after = await board(page);
  expect(after.shapes).toHaveLength(2);
  expect(after.shapes[1]).toMatchObject({ ...pv.ghost, text: "New step" });
  expect(after.connectors).toHaveLength(1);
});

test("an already connected target gets no duplicate; a target connected elsewhere still connects", async ({
  page,
}) => {
  await newBoard(page);
  const a = await add(page, 300, 420, "A");
  const b = await add(page, 600, 420, "B");
  const c = await add(page, 900, 420, "C");

  let p = await hover(page, b, "right");
  await page.mouse.click(p.x, p.y);
  expect((await board(page)).connectors.map((e) => [e.start.id, e.end.id])).toEqual([[b, c]]);

  p = await hover(page, a, "right");
  expect((await preview(page))!.target).toBe(b);
  await page.mouse.click(p.x, p.y);
  expect((await board(page)).shapes).toHaveLength(3);
  expect((await board(page)).connectors.map((e) => [e.start.id, e.end.id])).toEqual([
    [b, c],
    [a, b],
  ]);

  p = await hover(page, a, "right");
  const pv = (await preview(page))!;
  expect(pv.target).toBeNull();
  expect(pv.ghost).not.toBeNull();
  expect(pv.connector.end.id).not.toBe(b);
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.type("Branch");
  await page.keyboard.press("Escape");
  const after = await board(page);
  expect(after.shapes).toHaveLength(4);
  expect(after.connectors).toHaveLength(3);
  expect(after.connectors.filter((e) => e.start.id === a && e.end.id === b)).toHaveLength(1);
});

test("offset shapes use an elbow, and the upward preview stays clear of the selection bar", async ({
  page,
}) => {
  await newBoard(page);
  const t = await add(page, 700, 240, "Above");
  const s = await add(page, 640, 420, "Below");
  const p = await hover(page, s, "top");
  const pv = (await preview(page))!;
  expect(pv.target).toBe(t);
  expect(pv.connector.points.length).toBeGreaterThan(2);

  const bar = page.locator(".contextbar");
  await expect(bar).toBeVisible();
  const source = await point(page, s);
  await expect.poll(async () => (await bar.boundingBox())!.y).toBeGreaterThan(source.y);

  await page.mouse.click(p.x, p.y);
  expect((await board(page)).connectors[0]!.points).toEqual(pv.connector.points);
  expect((await bar.boundingBox())!.y).toBeGreaterThan(source.y);
});

test("dragging elsewhere preserves loose connectors and cancellation creates nothing", async ({ page }) => {
  await newBoard(page);
  await add(page, 640, 220, "Above");
  const s = await add(page, 640, 440, "Source");
  const p = await hover(page, s, "top");
  await page.mouse.down();
  await page.mouse.move(p.x, p.y - 30, { steps: 4 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect((await board(page)).connectors).toHaveLength(0);

  await hover(page, s, "top");
  await page.mouse.down();
  await page.mouse.move(1050, 300, { steps: 8 });
  expect(await page.evaluate(() => window.__wc!.targetId)).toBeNull();
  await page.mouse.up();
  const after = await board(page);
  expect(after.connectors).toHaveLength(1);
  expect(after.connectors[0]!.end.id).toBeNull();
  expect(after.shapes).toHaveLength(2);
});

test("the selection bar does not cover a downward preview when the source also connects upward", async ({
  page,
}) => {
  await newBoard(page);
  await add(page, 640, 260, "Above");
  const below = await add(page, 640, 600, "Below");
  const s = await add(page, 640, 430, "Middle");
  let p = await hover(page, s, "top");
  await page.mouse.click(p.x, p.y);

  p = await hover(page, s, "bottom");
  expect((await preview(page))!.target).toBe(below);
  const middle = await point(page, s);
  const target = await point(page, below);
  const bar = page.locator(".contextbar");
  await expect
    .poll(async () => {
      const box = (await bar.boundingBox())!;
      const horizontal = box.x <= middle.x && box.x + box.width >= middle.x;
      const vertical = box.y < target.y && box.y + box.height > middle.y;
      const upward = box.y < middle.y && box.y + box.height > (await point(page, s, "top")).y - 80;
      return { downwardCovered: horizontal && vertical, upwardCovered: horizontal && upward };
    })
    .toEqual({ downwardCovered: false, upwardCovered: false });
  await page.mouse.click(p.x, p.y);
  expect((await board(page)).connectors).toHaveLength(2);
});
