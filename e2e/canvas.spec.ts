import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.getByTestId("board-canvas")).toBeVisible();
  await page.waitForFunction(() => !!window.__wc);
}
const count = (page: Page) => page.evaluate(() => window.__wc!.scene.size);
const sel = (page: Page) => page.evaluate(() => window.__wc!.scene.selection.size);

test("rectangle: create, select, move, resize, duplicate, copy, paste, delete, undo, redo", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(400, 360, { steps: 5 });
  await page.mouse.move(460, 400, { steps: 5 });
  await page.mouse.up();
  expect(await count(page)).toBe(1);
  // a new diagram shape opens its text for typing (Whimsical); Esc leaves the text with the shape selected
  expect(await page.evaluate(() => window.__wc!.editingId)).not.toBeNull();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("toolbar", { name: "Selection" })).toBeVisible();

  // deselect, select by clicking
  await page.keyboard.press("Escape");
  expect(await sel(page)).toBe(0);
  await page.mouse.click(350, 350);
  expect(await sel(page)).toBe(1);

  // move
  const before = await page.evaluate(() => window.__wc!.scene.selected()[0]!.x);
  await page.mouse.move(350, 350);
  await page.mouse.down();
  await page.mouse.move(450, 350, { steps: 6 });
  await page.mouse.up();
  const after = await page.evaluate(() => window.__wc!.scene.selected()[0]!);
  expect(after.x - before).toBeGreaterThan(80);

  // resize via the bottom-right handle (screen coords from the editor)
  const b = await page.evaluate(() => window.__wc!.selectionScreenBounds()!);
  const canvasBox = (await page.getByTestId("board-canvas").boundingBox())!;
  await page.mouse.move(canvasBox.x + b.x + b.w, canvasBox.y + b.y + b.h);
  await page.mouse.down();
  await page.mouse.move(canvasBox.x + b.x + b.w + 60, canvasBox.y + b.y + b.h + 40, { steps: 6 });
  await page.mouse.up();
  const resized = await page.evaluate(() => window.__wc!.scene.selected()[0]!);
  expect(resized.w).toBeGreaterThan(after.w + 40);

  await page.keyboard.press("ControlOrMeta+d");
  expect(await count(page)).toBe(2);
  await page.keyboard.press("ControlOrMeta+c");
  await page.keyboard.press("ControlOrMeta+v");
  expect(await count(page)).toBe(3);
  await page.keyboard.press("Backspace");
  expect(await count(page)).toBe(2);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await count(page)).toBe(3);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  expect(await count(page)).toBe(2);
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await count(page)).toBe(3);
  // Delete lives in the ••• menu of the Whimsical-style shape bar
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page
    .getByRole("menuitem", { name: /^Delete/ })
    .first()
    .click();
  expect(await count(page)).toBe(2);
});

test("zoom fires on the typed character (AZERTY)", async ({ page }) => {
  await newBoard(page);
  const zoom = () => page.evaluate(() => window.__wc!.camera.zoom);
  // AZERTY: "-" is the unshifted 6 key (code Digit6); "=" is unshifted; "0" needs Shift.
  await page.evaluate(() => {
    const fire = (key: string, code: string, shiftKey = false) =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key, code, shiftKey, bubbles: true }));
    fire("-", "Digit6");
  });
  expect(await zoom()).toBe(0.75);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: ")", code: "Minus" })));
  expect(await zoom()).toBe(0.75); // the US "-" position types ")" on AZERTY: no zoom
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "=", code: "Slash" })));
  expect(await zoom()).toBe(1);
  await page.keyboard.press("=");
  expect(await zoom()).toBe(1.25);
  await page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "0", code: "Digit0", shiftKey: true })),
  );
  expect(await zoom()).toBe(1);
  await expect(page.getByRole("button", { name: "Zoom level" })).toHaveText("100%");
});

test("toolbar modes: W, H swap the toolbar, Q / Esc / ✕ leave", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await expect(page.getByRole("radio", { name: "Wireframe mode" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Frame", exact: true })).toBeVisible();
  await page.keyboard.press("e");
  await expect(page.getByPlaceholder("Search components")).toBeVisible();
  await page.getByRole("button", { name: "Unselect tool" }).click();
  await expect(page.getByPlaceholder("Search components")).toBeHidden();
  await page.keyboard.press("q");
  await expect(page.getByRole("radio", { name: "Diagram mode" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("h");
  await expect(page.getByRole("navigation", { name: "Drawing tools" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
  await page.getByRole("button", { name: "Pencil" }).click();
  await page.getByRole("button", { name: "Exit drawing mode" }).click();
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
});

test("shapes panel arms the rectangle tool", async ({ page }) => {
  await newBoard(page);
  await page.getByRole("button", { name: "Shapes" }).click();
  await page.getByRole("button", { name: /^Rectangle/ }).click();
  await page.mouse.click(600, 400);
  expect(await count(page)).toBe(1);
});

test("performance: 2,000 elements pan and zoom well inside a 60 fps frame budget", async ({ page }) => {
  await newBoard(page);
  await page.evaluate(() => {
    const e = window.__wc!;
    const tx = e.scene.begin("bulk");
    for (let i = 0; i < 2000; i++) {
      const x = (i % 50) * 60;
      const y = Math.floor(i / 50) * 60;
      tx.add({
        id: "p" + i,
        type: "shape",
        shape: "rect",
        font: { size: 14, bold: false, align: "center" },
        x,
        y,
        w: 48,
        h: 40,
        rotation: 0,
        groupIds: [],
        locked: false,
        radius: 4,
        text: i % 7 ? "" : "Node " + i,
        style: {
          fill: "#ffffff",
          stroke: "#293845",
          strokeStyle: i % 3 ? "solid" : "dashed",
          strokeWidth: 1.5,
          opacity: 1,
        },
      });
    }
    tx.commit();
    e.zoomToFit();
  });
  const samples: number[] = await page.evaluate(async () => {
    const e = window.__wc!;
    const canvas = document.querySelector<HTMLCanvasElement>("[data-testid=board-canvas]")!;
    const out: number[] = [];
    for (let i = 0; i < 90; i++) {
      if (i % 30 < 15) e.setCamera({ ...e.camera, ox: e.camera.ox + 7, oy: e.camera.oy + 3 });
      else e.zoomTo(e.camera.zoom * (i % 2 ? 1.04 : 0.97), { x: 600, y: 400 });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      out.push(Number(canvas.dataset.frameMs));
    }
    return out;
  });
  const drawn = await page.getByTestId("board-canvas").getAttribute("data-drawn");
  expect(Number(drawn)).toBeGreaterThan(1000);
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.floor(samples.length * 0.95)]!;
  console.log(`2,000 elements: median draw ${samples[samples.length >> 1]} ms, p95 ${p95} ms`);
  // 16.7 ms is the 60 fps budget; headless CI machines are slower than a Mac, so keep a margin.
  expect(p95).toBeLessThan(16);
});
