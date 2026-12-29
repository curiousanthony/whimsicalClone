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
const names = (page: Page) => page.evaluate(() => window.__wclib!.boards.map((b) => b.name));
const files = (page: Page) => page.evaluate(() => [...window.__wcfs!.files.keys()]);

test("a new board left empty disappears for good; one with content, or edited then emptied, stays", async ({
  page,
}) => {
  await ready(page);
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByTestId("board-canvas").waitFor();
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page.getByRole("heading", { name: "Recent" })).toBeVisible();
  await expect.poll(() => names(page)).toEqual([]);
  expect((await files(page)).filter((f) => f.includes("/library/") || f.includes("/backups/"))).toEqual([]);
  await expect(page.getByRole("listitem")).toHaveCount(0);

  // title menu "Back to home"
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByTestId("board-canvas").waitFor();
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Back to home" }).click();
  await expect.poll(() => names(page)).toEqual([]);

  // with content: kept
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByTestId("board-canvas").waitFor();
  await drawRect(page);
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect.poll(() => names(page)).toEqual(["Untitled board"]);

  // edited then emptied: kept
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByTestId("board-canvas").waitFor();
  await drawRect(page, 700, 450);
  await page.mouse.click(760, 480);
  await page.keyboard.press("Backspace");
  await expect.poll(() => page.evaluate(() => window.__wc!.scene.size)).toBe(0);
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect.poll(async () => (await names(page)).length).toBe(2);

  // renamed empty new board: kept
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByTestId("board-canvas").waitFor();
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.keyboard.type("Kept empty");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect.poll(() => names(page)).toContain("Kept empty");
});

test("reloading while an untouched empty new board is open removes it on the next launch", async ({
  page,
}) => {
  await ready(page);
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByTestId("board-canvas").waitFor();
  await page.reload();
  await page.waitForFunction(() => !!window.__wclib);
  await expect.poll(() => names(page)).toEqual([]);
});

test("right-click opens the board menu at the cursor, kept inside the window; … stays anchored", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(async () => {
    for (const n of ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta"])
      await window.__wclib!.createBoard({ name: n });
  });
  await page.getByRole("button", { name: "All boards" }).click();
  const card = page.getByRole("listitem", { name: "Theta" });
  const box = (await card.boundingBox())!;
  const cx = box.x + 40;
  const cy = box.y + 40;
  await page.mouse.click(cx, cy, { button: "right" });
  const menu = page.locator(".menu");
  await expect(menu).toBeVisible();
  const m = (await menu.boundingBox())!;
  expect(Math.abs(m.x - cx)).toBeLessThan(3);
  expect(Math.abs(m.y - cy)).toBeLessThan(3);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Open",
    "Rename",
    "Move to folder ›",
    "Board info",
    "Save as…",
    "Export…",
    "Duplicate",
    "Move to Trash",
  ]);
  await expect(menu.locator("svg")).toHaveCount(8);
  await page.keyboard.press("Escape");

  // near the bottom-right corner of the window: menu stays inside
  await page.mouse.click(1272, 792, { button: "right" }).catch(() => {});
  await page.keyboard.press("Escape");
  const last = page.getByRole("listitem").last();
  const lb = (await last.boundingBox())!;
  const rx = Math.min(1270, lb.x + lb.width - 4);
  const ry = Math.min(790, lb.y + lb.height - 4);
  await page.mouse.click(rx, ry, { button: "right" });
  await expect(menu).toBeVisible();
  const m2 = (await menu.boundingBox())!;
  expect(m2.x + m2.width).toBeLessThanOrEqual(1280);
  expect(m2.y + m2.height).toBeLessThanOrEqual(800);
  expect(m2.x).toBeGreaterThanOrEqual(0);
  expect(m2.y).toBeGreaterThanOrEqual(0);
  await page.mouse.click(700, 20);

  // "…" button anchors the menu to the card, not the cursor
  await card.getByRole("button", { name: "Board actions" }).click();
  await expect(menu).toBeVisible();
  await expect(menu).not.toHaveClass(/at-cursor/);
});

test("the board title menu has icons, and ⌘+/⌘−/⌘0 zoom the UI without changing canvas zoom", async ({
  page,
}) => {
  await ready(page);
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByTestId("board-canvas").waitFor();
  await page.getByRole("button", { name: "Board menu" }).click();
  const menu = page.locator(".menu");
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Rename",
    "Board info",
    "Save as…",
    "Export…",
    "Back to home",
  ]);
  await expect(menu.locator("svg")).toHaveCount(5);
  await page.keyboard.press("Escape");

  const ui = () => page.evaluate(() => document.documentElement.dataset.uiZoom);
  const cam = () => page.evaluate(() => window.__wc!.camera.zoom);
  await page.keyboard.press("Meta+Equal");
  await expect.poll(ui).toBe("1.1");
  expect(await cam()).toBe(1);
  await page.keyboard.press("Meta+Minus");
  await page.keyboard.press("Meta+Minus");
  await expect.poll(ui).toBe("0.9");
  await page.keyboard.press("Meta+0");
  await expect.poll(ui).toBe("1");
  const before = await cam();
  await page.keyboard.press("=");
  expect(await cam()).toBeGreaterThan(before);
  await expect.poll(ui).toBe("1");

  await page.keyboard.press("Meta+Equal");
  await page.reload();
  await page.waitForFunction(() => !!window.__wclib);
  await expect.poll(ui).toBe("1.1");
});
