import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.mouse.click(1100, 700);
}

async function addShape(page: Page, x: number, y: number) {
  await page.keyboard.press("r");
  await page.mouse.click(x, y);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
}

async function addLink(page: Page, x: number, y: number) {
  await page.evaluate(() => window.__wc!.setTool("wire:link"));
  await page.mouse.click(x, y);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
}

const bar = (page: Page) => page.getByRole("toolbar", { name: "Selection" });
const labels = (page: Page) =>
  bar(page)
    .locator("button")
    .evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
const boxes = (page: Page) =>
  page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({ type: e.type, x: e.x, y: e.y, w: e.w, h: e.h })),
  );

async function selectAll(page: Page) {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+a");
  await page.waitForTimeout(150);
}

test("four wireframe links: bar order, align top, distribute horizontally, one undo step each", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await addLink(page, 250, 320);
  await addLink(page, 400, 320);
  await addLink(page, 550, 260);
  await addLink(page, 700, 320);
  await selectAll(page);
  expect(await page.evaluate(() => window.__wc!.scene.selection.size)).toBe(4);
  expect(await labels(page)).toEqual([
    "Duplicate",
    "Colour",
    "Group",
    "Align left",
    "Center horizontally",
    "Align right",
    "Align top",
    "Center vertically",
    "Align bottom",
    "Distribute horizontally",
    "Distribute vertically",
    "Bring to front",
    "Send to back",
    "Lock",
    "Delete",
    "Deselect",
  ]);
  const start = await boxes(page);
  await bar(page).getByRole("button", { name: "Align top" }).click();
  let now = await boxes(page);
  const top = Math.min(...start.map((b) => b.y));
  expect(now.map((b) => b.y)).toEqual([top, top, top, top]);
  expect(now.map((b) => b.x)).toEqual(start.map((b) => b.x));

  await bar(page).getByRole("button", { name: "Distribute horizontally" }).click();
  now = await boxes(page);
  const sorted = [...now].sort((a, b) => a.x - b.x);
  const gaps = sorted.slice(1).map((b, i) => b.x - (sorted[i]!.x + sorted[i]!.w));
  for (const g of gaps) expect(Math.abs(g - gaps[0]!)).toBeLessThan(0.01);
  expect(sorted[0]!.x).toBe(Math.min(...start.map((b) => b.x)));

  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  expect((await boxes(page)).map((b) => [b.x, b.y])).toEqual(start.map((b) => [b.x, b.y]));
});

test("two selected: align buttons shown, distribute buttons hidden", async ({ page }) => {
  await newBoard(page);
  await addShape(page, 300, 300);
  await addShape(page, 600, 420);
  await selectAll(page);
  const l = await labels(page);
  expect(l).toContain("Align left");
  expect(l).toContain("Align bottom");
  expect(l).not.toContain("Distribute horizontally");
  expect(l).not.toContain("Distribute vertically");
});

test("connectors-only selection has no align controls; mixed selection ignores connectors for distribute", async ({
  page,
}) => {
  await newBoard(page);
  await addShape(page, 300, 300);
  await addShape(page, 560, 380);
  await addShape(page, 820, 320);
  await page.evaluate(() => {
    const e = window.__wc!;
    const s = e.scene.ordered();
    e.scene.setSelection([s[0]!.id]);
    e.keyDown({ key: "ArrowRight", altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
  });
  await page.keyboard.press("Escape");
  const connIds = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "connector")
      .map((e) => e.id),
  );
  expect(connIds.length).toBeGreaterThan(0);
  await page.evaluate((ids) => window.__wc!.scene.setSelection(ids), connIds);
  await page.waitForTimeout(150);
  if (connIds.length > 1) expect(await labels(page)).not.toContain("Align left");

  // two shapes + connectors: align yes, distribute no
  const shapeIds = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "shape")
      .map((e) => e.id),
  );
  await page.evaluate(([ids, conns]) => window.__wc!.scene.setSelection([...ids.slice(0, 2), ...conns]), [
    shapeIds,
    connIds,
  ] as const);
  await page.waitForTimeout(150);
  let l = await labels(page);
  expect(l).toContain("Align top");
  expect(l).not.toContain("Distribute horizontally");

  await page.evaluate(() => window.__wc!.scene.setSelection(window.__wc!.scene.ordered().map((e) => e.id)));
  await page.waitForTimeout(150);
  l = await labels(page);
  expect(l).toContain("Distribute vertically");
  const beforeConn = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "connector")
      .map((e) => e.points),
  );
  await bar(page).getByRole("button", { name: "Align top" }).click();
  const ys = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "shape")
      .map((e) => e.y),
  );
  expect(new Set(ys).size).toBe(1);
  const afterConn = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "connector")
      .map((e) => e.points),
  );
  expect(afterConn).not.toEqual(beforeConn);
});

test("keyboard ⌥ shortcuts align, and typing Option characters while editing text does not", async ({
  page,
}) => {
  await newBoard(page);
  await addShape(page, 300, 300);
  await addShape(page, 600, 420);
  await selectAll(page);
  await page.keyboard.press("Alt+w");
  const ys = await page.evaluate(() => window.__wc!.scene.ordered().map((e) => e.y));
  expect(ys[0]).toBe(ys[1]);

  // edit text of one shape and type an option character
  await page.keyboard.press("Escape");
  await page.mouse.dblclick(300, 300);
  await page.waitForTimeout(200);
  const editing = await page.evaluate(() => window.__wc!.editingId);
  expect(editing).toBeTruthy();
  const before = await page.evaluate(() => window.__wc!.scene.ordered().map((e) => [e.x, e.y]));
  await page.keyboard.press("Alt+a");
  await page.keyboard.press("Alt+w");
  const after = await page.evaluate(() => window.__wc!.scene.ordered().map((e) => [e.x, e.y]));
  expect(after).toEqual(before);
});

test("multi-selection context menu has no Align submenu; single element shows it disabled", async ({
  page,
}) => {
  await newBoard(page);
  await addShape(page, 300, 300);
  await addShape(page, 600, 420);
  await page.mouse.click(300, 300, { button: "right" });
  const align = page.getByRole("menuitem", { name: /^Align/ }).first();
  await expect(align).toBeVisible();
  await expect(align).toBeDisabled();
  await page.keyboard.press("Escape");
  await selectAll(page);
  await page.mouse.click(300, 300, { button: "right" });
  await expect(page.getByRole("menu").first()).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^Align/ })).toHaveCount(0);
});
