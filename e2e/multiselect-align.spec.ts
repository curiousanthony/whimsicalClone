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
    "Filter selection",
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
    "More",
  ]);
  await expect(bar(page).getByRole("button", { name: "Filter selection" })).toContainText("4");
  // Duplicate, Lock and Delete moved into More, as in Whimsical
  await bar(page).getByRole("button", { name: "More" }).click();
  const more = page.getByRole("menu", { name: "Selection actions" });
  await expect(more.getByRole("menuitem", { name: /^Duplicate/ })).toBeVisible();
  await expect(more.getByRole("menuitem", { name: /^Lock/ })).toBeVisible();
  await expect(more.getByRole("menuitem", { name: /^Delete/ }).first()).toBeVisible();
  await more.getByRole("menuitem", { name: "Arrange" }).click();
  await expect(
    page.getByRole("menu", { name: "Arrange" }).getByRole("menuitem", { name: "Bring to front" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.click(1100, 700);
  await selectAll(page);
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

test("mixed shapes and connectors: filter menu narrows the selection, then align", async ({ page }) => {
  await newBoard(page);
  await addShape(page, 260, 330);
  await addShape(page, 560, 250);
  await addShape(page, 860, 380);
  await page.evaluate(() => {
    const e = window.__wc!;
    const s = e.scene.ordered().filter((x) => x.type === "shape");
    e.scene.transact("connect", (tx) => {
      for (const [i, j] of [
        [0, 1],
        [1, 2],
      ]) {
        const A = s[i]! as (typeof s)[number] & { style: object };
        const B = s[j]!;
        tx.add({
          id: crypto.randomUUID(),
          type: "connector",
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          rotation: 0,
          groupIds: [],
          locked: false,
          style: { ...A.style, strokeStyle: "solid" },
          routing: "elbow",
          arrowStart: "none",
          arrowEnd: "arrow",
          text: "",
          points: [],
          start: { id: A.id, side: "right", x: A.x + A.w, y: A.y + A.h / 2 },
          end: { id: B.id, side: "left", x: B.x, y: B.y + B.h / 2 },
        } as never);
      }
    });
  });
  await selectAll(page);
  expect(await page.evaluate(() => window.__wc!.scene.selection.size)).toBe(5);
  expect((await labels(page)).slice(0, 3)).toEqual(["Filter selection", "Group", "Align left"]);
  await expect(bar(page).getByRole("button", { name: "Filter selection" })).toContainText("5");

  await bar(page).getByRole("button", { name: "Filter selection" }).click();
  const menu = page.getByRole("menu", { name: "Filter selection" });
  await expect(menu).toBeVisible();
  const text = await menu.innerText();
  expect(text).toMatch(/filter by type/i);
  expect(text).toMatch(/filter by shape/i);
  expect(text).toMatch(/filter by colou?r/i);
  await menu.getByRole("menuitem", { name: /^Shape/ }).click();
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__wc!.scene.selected().map((e) => e.type))).toEqual([
    "shape",
    "shape",
    "shape",
  ]);
  await expect(menu).toBeHidden();

  await bar(page).getByRole("button", { name: "Align top" }).click();
  const ys = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "shape")
      .map((e) => e.y),
  );
  expect(new Set(ys).size).toBe(1);

  // filtering to connectors leaves a connectors-only bar without align buttons
  await selectAll(page);
  await bar(page).getByRole("button", { name: "Filter selection" }).click();
  await page
    .getByRole("menu", { name: "Filter selection" })
    .getByRole("menuitem", { name: /^Connector/ })
    .click();
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__wc!.scene.selected().every((e) => e.type === "connector"))).toBe(
    true,
  );
  expect(await labels(page)).not.toContain("Align left");
  expect(await labels(page)).toContain("Filter selection");
});

test("diagram shapes: Filter selection comes first, and filtering by colour narrows", async ({ page }) => {
  await newBoard(page);
  await addShape(page, 300, 300);
  await addShape(page, 600, 420);
  await addShape(page, 860, 320);
  await selectAll(page);
  const l = await labels(page);
  expect(l[0]).toBe("Filter selection");
  expect(l.indexOf("Group")).toBeGreaterThan(l.indexOf("Rotate"));
  expect(l[l.length - 1]).toBe("More");
  expect(l).not.toContain("Duplicate");
  await page.evaluate(() => {
    const e = window.__wc!;
    const s = e.scene.ordered();
    e.scene.transact("colour", (tx) =>
      tx.update(s[2]!.id, { style: { ...s[2]!.style, stroke: "#2987D7", fill: "#d9e9ff" } }),
    );
  });
  await selectAll(page);
  await bar(page).getByRole("button", { name: "Filter selection" }).click();
  await page.getByRole("menu", { name: "Filter selection" }).getByRole("menuitem", { name: /^Blue/ }).click();
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__wc!.scene.selection.size)).toBe(1);
});
