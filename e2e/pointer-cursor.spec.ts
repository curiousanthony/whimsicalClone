import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
}

async function toggle(page: Page, enabled: boolean) {
  await page.keyboard.press("Control+k");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await menu.getByLabel("Search commands").fill("pointer cursor");
  const option = menu.getByRole("option", {
    name: `${enabled ? "Turn on" : "Turn off"} pointer cursor on interactive elements`,
  });
  await expect(option).toHaveCSS("cursor", enabled ? "default" : "pointer");
  await option.click();
  await expect(page.locator("html")).toHaveAttribute("data-pointer-cursor", enabled ? "on" : "off");
}

const canvasCursor = (page: Page) =>
  page.getByTestId("board-canvas").evaluate((el) => getComputedStyle(el.parentElement!).cursor);

test("home, toolbar and context menus show a hand cursor, and the choice survives a reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await expect(page.getByRole("button", { name: "New board" })).toHaveCSS("cursor", "pointer");
  await expect(page.getByRole("textbox", { name: "Search boards" })).toHaveCSS("cursor", "text");

  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.keyboard.press("r");
  await page.mouse.click(400, 300);
  await page.keyboard.type("Check cursors");
  await expect(page.getByTestId("text-editor")).toHaveCSS("cursor", "text");
  await page.keyboard.press("Escape");

  const duplicate = page.getByRole("button", { name: "Duplicate", exact: true });
  await expect(duplicate).toHaveCSS("cursor", "pointer");
  await expect(page.getByRole("button", { name: "Redo", exact: true })).toHaveCSS("cursor", "default");

  await toggle(page, false);
  await expect(page.getByRole("button", { name: "Select", exact: true })).toHaveCSS("cursor", "default");

  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  await page.reload();
  await page.waitForFunction(() => !!window.__wclib);
  await expect(page.getByRole("button", { name: "New board" })).toHaveCSS("cursor", "default");

  await page.getByRole("button", { name: /^Open/ }).first().click();
  await page.waitForFunction(() => !!window.__wc);
  await expect(page.getByRole("button", { name: "Select", exact: true })).toHaveCSS("cursor", "default");
  await toggle(page, true);
  await expect(page.getByRole("button", { name: "Select", exact: true })).toHaveCSS("cursor", "pointer");

  await page.keyboard.press("r");
  await page.mouse.click(400, 300);
  await page.keyboard.press("Escape");
  await page.mouse.click(460, 340, { button: "right" });
  await expect(page.getByRole("menuitem", { name: /^Copy\b/ }).first()).toHaveCSS("cursor", "pointer");
});

test("wireframe controls show a hand while drawing, text and resize keep their own cursors", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  const picker = page.getByRole("region", { name: "components" });
  await expect(picker.locator("header")).toHaveCSS("cursor", "pointer");
  await expect(picker.getByRole("textbox")).toHaveCSS("cursor", "text");
  await picker.getByRole("button", { name: /^Checkbox/ }).click();
  await page.mouse.move(400, 300);
  expect(await canvasCursor(page)).toBe("crosshair");
  await page.mouse.click(400, 300);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.mouse.click(1100, 700);

  const box = await page.evaluate(() => {
    const e = window.__wc!.scene.ordered().find((x) => x.type === "wire")!;
    return { id: e.id, x: e.x, y: e.y, w: e.w, h: e.h };
  });
  await page.mouse.move(box.x + 9, box.y + box.h / 2);
  await expect.poll(() => canvasCursor(page)).toBe("pointer");
  await page.mouse.click(box.x + 9, box.y + box.h / 2);
  expect(
    await page.evaluate(
      (id) => (window.__wc!.scene.get(id) as unknown as { checked?: boolean }).checked,
      box.id,
    ),
  ).toBe(true);

  await page.mouse.click(1100, 700);
  await toggle(page, false);
  await page.mouse.move(box.x + 9, box.y + box.h / 2);
  await expect.poll(() => canvasCursor(page)).toBe("default");
  await toggle(page, true);

  await page.keyboard.press("q");
  await page.keyboard.press("r");
  await page.mouse.click(650, 480);
  await page.keyboard.press("Escape");
  const shape = await page.evaluate(() => {
    const e = window.__wc!.scene.ordered().find((x) => x.type === "shape")!;
    return { x: e.x, y: e.y, w: e.w, h: e.h };
  });
  await page.mouse.move(shape.x + shape.w, shape.y + shape.h);
  await expect.poll(() => canvasCursor(page)).toBe("nwse-resize");

  await page.keyboard.press("h");
  await page.mouse.move(1000, 300);
  await expect.poll(() => canvasCursor(page)).toContain("image/svg+xml");
  await toggle(page, false);
  await page.mouse.move(1010, 310);
  await expect.poll(() => canvasCursor(page)).toContain("image/svg+xml");
});

test("note links and checklist boxes follow the cursor preference", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(300, 300);
  await page.keyboard.type("Study");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+Shift+m");
  const panel = page.getByTestId("note-panel");
  await expect(panel).toBeVisible();
  const editor = panel.locator(".ProseMirror");
  await editor.click();
  await page.keyboard.type("_ Read chapter");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.evaluate(() => navigator.clipboard.writeText("[Whimsical](https://whimsical.com)"));
  await page.keyboard.press("ControlOrMeta+v");
  const link = editor.locator("a");
  await expect(link).toBeVisible();
  const task = editor.locator('li[data-item-type="task"]').first();
  const boxCursor = () => task.evaluate((el) => getComputedStyle(el, "::before").cursor);
  await expect(link).toHaveCSS("cursor", "pointer");
  expect(await boxCursor()).toBe("pointer");
  await page.mouse.click(1000, 720);
  await toggle(page, false);
  await expect(link).toHaveCSS("cursor", "default");
  expect(await boxCursor()).toBe("default");
  await toggle(page, true);
  await expect(link).toHaveCSS("cursor", "pointer");
});

test("command label follows external changes, and trashed boards keep the arrow cursor", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("Control+k");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await menu.getByLabel("Search commands").fill("pointer cursor");
  await expect(
    menu.getByRole("option", { name: "Turn off pointer cursor on interactive elements" }),
  ).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(new StorageEvent("storage", { key: "whimsy.pointerCursor", newValue: "off" })),
  );
  await expect(
    menu.getByRole("option", { name: "Turn on pointer cursor on interactive elements" }),
  ).toHaveCSS("cursor", "default");
  await page.evaluate(() =>
    window.dispatchEvent(new StorageEvent("storage", { key: "whimsy.pointerCursor", newValue: "on" })),
  );
  await expect(
    menu.getByRole("option", { name: "Turn off pointer cursor on interactive elements" }),
  ).toHaveCSS("cursor", "pointer");
  await page.keyboard.press("Escape");

  await page.keyboard.press("r");
  await page.mouse.click(400, 300);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  const card = page.getByRole("listitem", { name: "Untitled board" });
  const thumb = card.getByRole("button", { name: /^Open/ });
  await expect(thumb).toHaveCSS("cursor", "pointer");
  await card.hover();
  await card.getByRole("button", { name: "Board actions" }).click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await page.getByRole("button", { name: "Trash" }).click();
  await expect(thumb).toHaveCSS("cursor", "default");
  await card.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await page.getByRole("button", { name: "All boards" }).click();
  await expect(thumb).toHaveCSS("cursor", "pointer");
});
