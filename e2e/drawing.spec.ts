import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}
const els = (page: Page) =>
  page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .map((e) => ({ type: e.type, pts: "pts" in e ? JSON.stringify(e.pts) : null })),
  );
async function draw(page: Page, pts: [number, number][]) {
  await page.mouse.move(pts[0]![0], pts[0]![1]);
  await page.mouse.down();
  for (const q of pts.slice(1)) await page.mouse.move(q[0], q[1], { steps: 3 });
  await page.mouse.up();
}

test("drawing mode: H enters, strokes, eraser, selector, detect shapes, Q returns, reload keeps strokes", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("h");
  await expect(page.getByRole("navigation", { name: "Drawing tools" })).toBeVisible();
  const wave: [number, number][] = [];
  for (let x = 300; x <= 600; x += 10) wave.push([x, 300 + 30 * Math.sin(x / 30)]);
  await draw(page, wave);
  await page.keyboard.press("Shift+H");
  await draw(
    page,
    wave.map(([x, y]) => [x, y + 120] as [number, number]),
  );
  expect((await els(page)).map((e) => e.type)).toEqual(["stroke", "stroke"]);

  // eraser removes the whole stroke it touches
  await page.keyboard.press("e");
  await page.mouse.move(450, 420);
  await page.mouse.down();
  await page.mouse.move(455, 420);
  await page.mouse.up();
  expect((await els(page)).length).toBe(1);
  await page.keyboard.press("ControlOrMeta+z");
  expect((await els(page)).length).toBe(2);

  // selector picks a stroke and Delete removes it
  await page.keyboard.press("s");
  await page.mouse.click(450, 320);
  expect(await page.evaluate(() => window.__wc!.scene.selection.size)).toBe(1);
  await page.keyboard.press("Delete");
  expect((await els(page)).length).toBe(1);

  // detect shapes turns a rough oval into an oval shape
  await page.keyboard.press("h");
  await page.getByRole("button", { name: "Detect shapes" }).click();
  const oval: [number, number][] = [];
  for (let t = 0; t <= 6.4; t += 0.15) oval.push([800 + 80 * Math.cos(t), 300 + 50 * Math.sin(t)]);
  await draw(page, oval);
  expect((await els(page)).map((e) => e.type)).toEqual(["stroke", "shape"]);

  const before = await els(page);
  await page.keyboard.press("q");
  await expect(page.getByRole("navigation", { name: "Drawing tools" })).toBeHidden();
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => !!window.__wclib);
  await page
    .getByRole("button", { name: /Untitled board/ })
    .first()
    .click();
  await page.waitForFunction(() => !!window.__wc);
  expect(await els(page)).toEqual(before);
});
