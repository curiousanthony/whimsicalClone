import { expect, test, type Page } from "@playwright/test";

async function openSeededBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.evaluate(async () => {
    const lib = window.__wclib!;
    const shape = {
      id: "s1",
      type: "shape",
      shape: "rect",
      x: 100,
      y: 120,
      w: 180,
      h: 90,
      rotation: 0,
      groupIds: [],
      locked: false,
      radius: 2,
      text: "Player Types",
      style: { fill: "#ffffff", stroke: "#293845", strokeStyle: "solid", strokeWidth: 2, opacity: 1 },
    };
    await lib.createBoard({
      name: "Panel board",
      scene: { elements: { s1: shape }, order: ["s1"] } as never,
    });
  });
  await page.reload();
  await page.getByRole("listitem", { name: "Panel board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);
}

test("typing shortcuts, checklists, callouts via / menu, autosave and reload", async ({ page }) => {
  await openSeededBoard(page);
  await page.evaluate(() => window.__wc!.openNote("s1"));
  const panel = page.getByTestId("note-panel");
  await expect(panel).toBeVisible();

  const editor = panel.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await editor.click();

  // # heading, - bullet, Tab nested bullet, _ checklist
  await page.keyboard.type("# Five Player Types");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- Players");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Extrinsic rewards");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.type("_ Review Marczewski");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  // / menu to insert a Warning callout
  await page.keyboard.type("/warn");
  await expect(page.getByTestId("note-slash-menu")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Avoid over-gamifying");

  // Tick the checklist box
  const taskLi = editor.locator('li[data-item-type="task"]').first();
  await expect(taskLi).toBeVisible();
  const box = await taskLi.boundingBox();
  await page.mouse.click(box!.x + 8, box!.y + 10);
  await expect(taskLi).toHaveAttribute("data-checked", "true");

  // Verify callout rendered with data-callout="warning"
  await expect(editor.locator('blockquote[data-callout="warning"]')).toContainText("Avoid over-gamifying");

  // Wait for coalesced commit + autosave
  await page.waitForFunction(() => (window.__wc?.scene.get("s1")?.note?.markdown?.length ?? 0) > 0);
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible({ timeout: 5000 });
  const md = await page.evaluate(() => window.__wc!.scene.get("s1")?.note?.markdown ?? "");
  expect(md).toContain("# Five Player Types");
  expect(md).toMatch(/^[-*] \[x\] Review Marczewski$/m);
  expect(md).toContain("> [!WARNING]");
  expect(md).toContain("> Avoid over-gamifying");

  // Reload and verify lossless round-trip
  await page.reload();
  await page.getByRole("listitem", { name: "Panel board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.evaluate(() => window.__wc!.openNote("s1"));
  await expect(page.locator('blockquote[data-callout="warning"]')).toContainText("Avoid over-gamifying");
  await expect(page.locator('li[data-item-type="task"][data-checked="true"]')).toContainText(
    "Review Marczewski",
  );
});

test("paste Markdown and rich text, Copy Markdown, Esc closes and canvas shortcuts stay silent", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openSeededBoard(page);
  await page.evaluate(() => window.__wc!.openNote("s1"));
  const panel = page.getByTestId("note-panel");
  const editor = panel.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await editor.click();

  // Typing canvas shortcut letters (r, m, n) inside the panel must not change tool or add elements
  await page.keyboard.type("rmn ");
  expect(await page.evaluate(() => window.__wc!.scene.size)).toBe(1);
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("select");

  // Paste Markdown including a callout and checklist
  const mdPaste = "## Pasted section\n\n- [ ] Check me\n\n> [!TIP]\n> Great shortcut";
  await page.evaluate(async (t) => navigator.clipboard.writeText(t), mdPaste);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(editor.locator("h2")).toContainText("Pasted section");
  await expect(editor.locator('blockquote[data-callout="tip"]')).toContainText("Great shortcut");

  // Paste rich HTML text
  await page.evaluate(async () => {
    const html = '<p>Rich <strong>bold</strong> and <a href="https://whimsical.com">link</a></p>';
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob(["Rich bold and link"], { type: "text/plain" }),
      }),
    ]);
  });
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(editor.locator("strong")).toContainText("bold");
  await expect(editor.locator('a[href^="https://whimsical.com"]')).toContainText("link");

  // Copy Markdown button puts Markdown on clipboard
  await panel.getByRole("button", { name: "Copy Markdown" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("## Pasted section");
  expect(copied).toContain("> [!TIP]");

  // Esc closes the panel and returns focus to canvas; undo reverts the coalesced edit in one step
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  const hadNote = await page.evaluate(() => !!window.__wc!.scene.get("s1")?.note?.markdown);
  expect(hadNote).toBe(true);
  await page.keyboard.press("ControlOrMeta+z");
  const afterUndo = await page.evaluate(() => window.__wc!.scene.get("s1")?.note);
  expect(afterUndo).toBeUndefined();
});

test("copying a multi-block callout puts the GFM alert, not the internal marker, on the clipboard", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openSeededBoard(page);
  await page.evaluate(() => window.__wc!.openNote("s1"));
  const panel = page.getByTestId("note-panel");
  const editor = panel.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await editor.click();
  const md = "> [!TIP]\n> First paragraph\n>\n> Second paragraph\n\nAfter";
  await page.evaluate(async (t) => navigator.clipboard.writeText(t), md);
  await page.keyboard.press("ControlOrMeta+v");
  await expect(editor.locator('blockquote[data-callout="tip"]')).toContainText("Second paragraph");

  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+c");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).not.toContain("WHIMSYCALLOUT");
  expect(copied).toContain("> [!TIP]");
  expect(copied).toContain("Second paragraph");
});
