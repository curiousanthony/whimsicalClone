import { expect, test, type Page } from "@playwright/test";

async function ready(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
}
async function drawRect(page: Page, x = 400, y = 300) {
  await page.keyboard.press("r");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 90, { steps: 5 });
  await page.mouse.up();
}
const card = (page: Page, name: string) => page.getByRole("listitem", { name });

test("create a board, quit, relaunch: it's in Recents with an up-to-date thumbnail", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.getByTestId("board-canvas")).toBeVisible();
  await drawRect(page);
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(card(page, "Untitled board").locator("img")).toBeVisible();
  const thumb1 = await card(page, "Untitled board").locator("img").getAttribute("src");

  await page.reload(); // relaunch (boards live in IndexedDB in the web build, in Application Support on a Mac)
  await expect(card(page, "Untitled board").locator("img")).toHaveAttribute("src", thumb1!);

  // edit again: the thumbnail changes; reopening without edits keeps it
  await card(page, "Untitled board").getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => window.__wc?.scene.size === 1);
  await drawRect(page, 700, 450);
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(card(page, "Untitled board").locator("img")).not.toHaveAttribute("src", thumb1!);
  const renders = await page.evaluate(() => window.__wclib!.get(window.__wclib!.boards[0]!.id)!.thumbHash);
  await card(page, "Untitled board").getByRole("button", { name: /^Open/ }).click();
  await page.getByRole("button", { name: "Back to home" }).click();
  expect(await page.evaluate(() => window.__wclib!.boards[0]!.thumbHash)).toBe(renders);
});

test("Save as… to a NAS keeps the folder; unmounting it shows offline + Relink without blocking", async ({
  page,
}) => {
  await ready(page);
  // folder + board
  await page.getByRole("button", { name: "New folder" }).click();
  await page.getByRole("textbox", { name: "Folder name" }).fill("Clients");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await drawRect(page);
  // rename from the title menu
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("textbox", { name: "Board name" }).fill("Roadmap");
  await page.keyboard.press("Enter");
  // Save as… (the web build asks for a path with a prompt; the Mac app shows the native save panel)
  page.once("dialog", (d) => d.accept("/Volumes/NAS/Boards/Roadmap.wcboard"));
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Save as…" }).click();
  await expect(page.getByText("Saved to /Volumes/NAS/Boards/Roadmap.wcboard")).toBeVisible();
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Board info" }).click();
  await expect(page.getByTestId("board-path")).toContainText("/Volumes/NAS/Boards/Roadmap.wcboard");
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Back to home" }).click();

  await expect(card(page, "Roadmap")).toContainText("On NAS");
  await expect(card(page, "Roadmap")).toContainText("Clients");

  // unplug the NAS
  await page.evaluate(() => window.__wcfs!.unmount("/Volumes/NAS"));
  await card(page, "Roadmap").getByRole("button", { name: "Board actions" }).click({ force: true });
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__wclib!.refreshStatus());
  await expect(card(page, "Roadmap")).toContainText("Unavailable: NAS offline");
  await expect(card(page, "Roadmap").getByRole("button", { name: "Relink…" })).toBeVisible();
  // still opens (from the local backup) and editing doesn't block
  await card(page, "Roadmap").getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);
  await expect(page.getByRole("alert")).toContainText("location unavailable");
  await drawRect(page, 650, 420);
  await expect(page.getByRole("status").filter({ hasText: "Not saved: location unavailable" })).toBeVisible();
  // plug it back: autosave retries and catches up
  await page.evaluate(() => window.__wcfs!.mount("/Volumes/NAS"));
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: 12_000 });
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(card(page, "Roadmap")).not.toContainText("Unavailable");
});

test("Relink… a board whose file was moved", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await drawRect(page);
  // let the autosave land first, so it can't recreate the file after it is moved
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  const path = await page.evaluate(async () => {
    const lib = window.__wclib!;
    const b = lib.boards[0]!;
    await window.__wcfs!.move(b.path, "/Users/anthony/Moved.wcboard");
    await lib.refreshStatus();
    return b.path;
  });
  expect(path).toContain("/AppData/library/");
  await expect(card(page, "Untitled board")).toContainText("File not found");
  page.once("dialog", (d) => d.accept("/Users/anthony/Moved.wcboard"));
  await card(page, "Untitled board").getByRole("button", { name: "Relink…" }).click();
  await expect(card(page, "Untitled board")).not.toContainText("File not found");
});

test("folders, move, search, trash and restore", async ({ page }) => {
  await ready(page);
  await page.evaluate(async () => {
    const lib = window.__wclib!;
    for (const n of ["Product ideas", "Mobile app wireframes", "Q1 roadmap mind map"])
      await lib.createBoard({ name: n });
  });
  await page.getByRole("button", { name: "All boards" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);

  await page.getByRole("button", { name: "New folder" }).click();
  await page.getByRole("textbox", { name: "Folder name" }).fill("Product");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "All boards" }).click();
  await card(page, "Product ideas").getByRole("button", { name: "Board actions" }).click();
  await page.getByRole("menuitem", { name: "Move to folder ›" }).click();
  await page.getByRole("menuitem", { name: "Product" }).click();
  await page.getByRole("button", { name: /^Product\s+1$/ }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);

  // global search (⌘J)
  await page.keyboard.press("ControlOrMeta+j");
  await page.keyboard.type("wirefr");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expect(card(page, "Mobile app wireframes")).toBeVisible();
  await page.getByRole("textbox", { name: "Search boards" }).fill("");

  await page.getByRole("button", { name: "All boards" }).click();
  await card(page, "Q1 roadmap mind map").getByRole("button", { name: "Board actions" }).click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Trash" }).click();
  await card(page, "Q1 roadmap mind map").getByRole("button", { name: "Board actions" }).click();
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await page.getByRole("button", { name: "All boards" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
});
