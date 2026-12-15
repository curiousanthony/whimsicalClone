import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}
const count = (page: Page, type: string) =>
  page.evaluate((t) => window.__wc!.scene.ordered().filter((e) => e.type === t).length, type);

test("flowchart from the keyboard: shapes, quick add, text editing, connectors survive reload", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("u");
  await page.mouse.click(260, 300);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.type("Start");
  await page.keyboard.press("Escape");
  for (let i = 1; i < 6; i++) {
    await page.keyboard.press("Alt+ArrowRight");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Step " + i);
    await page.keyboard.press("Escape");
  }
  expect(await count(page, "shape")).toBe(6);
  expect(await count(page, "connector")).toBe(5);
  // undo / redo the last step as one unit each
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  expect(await count(page, "shape")).toBe(5);
  await page.keyboard.press("Control+Shift+z");
  await page.keyboard.press("Control+Shift+z");
  expect(await count(page, "shape")).toBe(6);

  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  await page.reload();
  await page.getByRole("listitem", { name: "Untitled board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => window.__wc?.scene.size === 11);
  const attached = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "connector")
      .every((c) => c.type === "connector" && c.start.id && c.end.id),
  );
  expect(attached).toBe(true);
});

test("connector tool, sticky note, text, section, all tools panel", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(300, 300);
  await page.keyboard.press("d");
  await page.mouse.click(700, 300);
  await page.keyboard.press("c");
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(500, 310, { steps: 5 });
  await page.mouse.move(700, 300, { steps: 5 });
  await page.mouse.up();
  expect(await count(page, "connector")).toBe(1);

  await page.keyboard.press("n");
  await page.mouse.click(300, 600);
  await page.keyboard.type("Sticky");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("t");
  await page.mouse.click(600, 600);
  await page.keyboard.type("Title");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press(".");
  await page.mouse.click(900, 600);
  expect(await count(page, "sticky")).toBe(1);
  expect(await count(page, "text")).toBe(1);
  expect(await count(page, "section")).toBe(1);

  await page.keyboard.press("Escape");
  await page.keyboard.press("/");
  const panel = page.getByRole("region", { name: "all tools" });
  await expect(panel).toBeVisible();
  await panel.getByPlaceholder("Search all tools").fill("cyl");
  await panel.getByRole("button", { name: /Cylinder/ }).click();
  await page.mouse.click(1000, 300);
  expect(
    await page.evaluate(() =>
      window.__wc!.scene.ordered().some((e) => e.type === "shape" && e.shape === "cylinder"),
    ),
  ).toBe(true);
});
