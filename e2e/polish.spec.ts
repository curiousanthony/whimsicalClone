import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}
async function addShape(page: Page, x: number, y: number) {
  await page.keyboard.press("r");
  await page.mouse.click(x, y);
  await page.keyboard.press("Escape"); // leaves the text the new shape opened
  await page.keyboard.press("Escape");
}
const shapes = (page: Page) =>
  page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "shape")
      .map((e) => ({ x: e.x, y: e.y, link: e.link })),
  );
const mod = process.platform === "darwin" ? "Meta" : "Control";

test("⌘K opens the command menu; typing filters; Enter runs the command", async ({ page }) => {
  await newBoard(page);
  await addShape(page, 400, 300);
  await addShape(page, 700, 420);
  await page.keyboard.press(mod + "+a");
  await page.keyboard.press(mod + "+k");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await expect(menu).toBeVisible();
  await page.keyboard.type("align top");
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  const [a, b] = await shapes(page);
  expect(a!.y).toBe(b!.y);
});

test("right-click a shape opens the context menu; the selection bar Align left works", async ({ page }) => {
  await newBoard(page);
  await addShape(page, 400, 300);
  await addShape(page, 700, 420);
  await page.keyboard.press(mod + "+a");
  await page.mouse.click(700, 420, { button: "right" });
  const menu = page.getByRole("menu").first();
  await expect(menu).toBeVisible();
  // Multi-selections align from the selection bar, as in Whimsical (no Align submenu here).
  await expect(page.getByRole("menuitem", { name: /^Align/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("toolbar", { name: "Selection" }).getByRole("button", { name: "Align left" }).click();
  const [a, b] = await shapes(page);
  expect(a!.x).toBe(b!.x);
  // empty canvas: board actions
  await page.mouse.click(1100, 150, { button: "right" });
  await expect(page.getByRole("menuitem", { name: /Select all/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem", { name: /Select all/ })).toBeHidden();
});

test("? shows the shortcut sheet; K adds a link and a badge", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("Shift+?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeHidden();
  await addShape(page, 400, 300);
  await page.mouse.click(400, 300);
  await page.keyboard.press("k");
  await page.getByRole("textbox", { name: "Link address" }).fill("whimsical.com");
  await page.keyboard.press("Enter");
  expect((await shapes(page))[0]!.link).toBe("https://whimsical.com");
});

test("Layout tidies a connected flowchart left to right", async ({ page }) => {
  await newBoard(page);
  await addShape(page, 600, 500);
  await addShape(page, 300, 200);
  await page.evaluate(() => {
    const e = window.__wc!;
    const [a, b] = e.scene.ordered();
    e.scene.transact("arrow", (tx) =>
      tx.add({
        ...a!,
        id: "c1",
        type: "connector",
        start: { id: a!.id, side: null, x: a!.x, y: a!.y },
        end: { id: b!.id, side: null, x: b!.x, y: b!.y },
        routing: "elbow",
        arrowStart: "none",
        arrowEnd: "arrow",
        text: "",
        points: [],
      } as never),
    );
  });
  await page.getByRole("button", { name: "Tidy up layout" }).click();
  const [a, b] = await shapes(page);
  expect(b!.x).toBeGreaterThan(a!.x);
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(8);
});
