import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}
const nodes = (page: Page) =>
  page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "mindnode")
      .map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h, text: e.type === "mindnode" ? e.text : "" })),
  );

test("mind map built from the keyboard, collapse, no overlaps, survives reload", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("m");
  await page.mouse.click(200, 400);
  await page.keyboard.type("Root");
  await page.keyboard.press("Tab");
  for (const [b, kids] of [
    ["A", ["A1", "A2", "A3"]],
    ["B", ["B1", "B2"]],
  ] as const) {
    await page.keyboard.type(b);
    await page.keyboard.press("Tab");
    for (let i = 0; i < kids.length; i++) {
      await page.keyboard.type(kids[i]);
      if (i < kids.length - 1) await page.keyboard.press("Enter");
    }
    await page.keyboard.press("Escape");
    if (b === "A") {
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("Enter"); // enter edit on A
      await page.keyboard.press("Enter"); // create sibling B
    }
  }
  await page.keyboard.press("Escape");
  const list = await nodes(page);
  expect(list.map((n) => n.text).sort()).toEqual(["A", "A1", "A2", "A3", "B", "B1", "B2", "Root"]);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i],
        b = list[j];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      expect(overlap, a.text + " / " + b.text).toBe(false);
    }

  // collapse branch A from the keyboard
  const pt = await page.evaluate(() => {
    const e = window.__wc!;
    const a = e.scene.ordered().find((n) => n.type === "mindnode" && n.text === "A")!;
    const c = e.camera;
    return { x: (a.x + 8) * c.zoom + c.ox, y: (a.y + a.h / 2) * c.zoom + c.oy };
  });
  await page.mouse.click(pt.x, pt.y);
  await page.keyboard.press("Control+/");
  const hidden = await page.evaluate(
    () => window.__wc!.scene.ordered().filter((n) => n.type === "mindnode" && n.hidden).length,
  );
  expect(hidden).toBe(3);

  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  await page.reload();
  await page.getByRole("listitem", { name: "Untitled board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => window.__wc?.scene.size === 8);
  const after = await page.evaluate(
    () => window.__wc!.scene.ordered().filter((n) => n.type === "mindnode" && n.hidden).length,
  );
  expect(after).toBe(3);
});
