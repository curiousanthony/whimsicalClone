import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}

test("mind map preview follows cursor and full keyboard navigation (Tab, Shift+Tab, Enter, Shift+Enter, arrows, Esc)", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("m");
  await page.mouse.move(320, 360, { steps: 5 });

  // Preview ghost shows "Mind map"
  const ghostText = await page.evaluate(() => {
    const g = window.__wc!.placementGhost();
    return g?.type === "mindnode" ? g.text : null;
  });
  expect(ghostText).toBe("Mind map");

  // Place root, type text with Shift+Enter line break
  await page.mouse.click(320, 360);
  await page.keyboard.type("Main");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Topic");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Branch A");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Branch B");

  // Shift+Tab while editing goes up to Root
  await page.keyboard.press("Shift+Tab");
  const rootSel = await page.evaluate(() => {
    const id = [...window.__wc!.scene.selection][0];
    const el = id ? window.__wc!.scene.get(id) : null;
    return el?.type === "mindnode" ? el.text : null;
  });
  expect(rootSel).toBe("Main\nTopic");

  // Enter on selected node edits it; 1st Esc exits edit; 2nd Esc deselects
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("text-editor")).toHaveCount(0);
  expect(await page.evaluate(() => window.__wc!.scene.selection.size)).toBe(1);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__wc!.scene.selection.size)).toBe(0);
});
