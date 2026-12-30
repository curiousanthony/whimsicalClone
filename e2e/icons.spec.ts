import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}
const icons = (page: Page) =>
  page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "icon")
      .map((e) =>
        e.type === "icon"
          ? { name: e.name, variant: e.variant, cx: e.x + e.w / 2, cy: e.y + e.h / 2, w: e.w }
          : null,
      ),
  );

test("X, type cloud, Enter: the icon follows the cursor and a click places it; offline", async ({
  page,
  context,
}) => {
  await newBoard(page);
  await context.setOffline(true);
  await page.keyboard.press("x");
  await expect(page.getByRole("region", { name: "Icons" })).toBeVisible();
  await page.keyboard.type("cloud");
  await expect(page.getByRole("button", { name: "Cloud", exact: true })).toBeVisible();
  await page.keyboard.press("Enter");
  // the panel stays in place of the toolbar with the armed icon highlighted until it is placed
  await expect(page.getByRole("button", { name: "Cloud", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("icon:cloud");
  await page.mouse.move(600, 400);
  await page.mouse.click(600, 400);
  await expect(page.getByRole("region", { name: "Icons" })).toBeHidden();
  const list = await icons(page);
  expect(list).toHaveLength(1);
  const world = await page.evaluate(() => {
    const c = window.__wc!.camera;
    return { x: (600 - c.ox) / c.zoom, y: (400 - c.oy) / c.zoom };
  });
  expect(list[0]!.name).toBe("cloud");
  expect(list[0]!.variant).toBe("colour");
  // the icon hangs from the cursor: its top-left corner lands on the click (Whimsical)
  expect(Math.abs(list[0]!.cx - list[0]!.w / 2 - world.x)).toBeLessThanOrEqual(12);
  expect(Math.abs(list[0]!.cy - list[0]!.w / 2 - world.y)).toBeLessThanOrEqual(12);
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("select");
  expect(await page.evaluate(() => window.__wc!.scene.selection.size)).toBe(1);

  // Esc cancels an armed icon
  await page.keyboard.press("x");
  await page.keyboard.type("rocket");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.mouse.click(300, 300);
  expect(await icons(page)).toHaveLength(1);

  // the format bar switches the style
  await page.mouse.click(600, 400);
  await page.getByRole("radio", { name: "Outline icon" }).click();
  expect((await icons(page))[0]!.variant).toBe("outline");
  await context.setOffline(false);
});

test("⇧X on a mind map node attaches the icon to that node, and it survives reload", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("m");
  await page.mouse.click(300, 400);
  await page.keyboard.type("Plan");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Ship");
  await page.keyboard.press("Escape");
  const before = await page.evaluate(() => {
    const n = window.__wc!.scene.selected()[0]!;
    return n.type === "mindnode" ? { text: n.text, w: n.w } : null;
  });
  expect(before?.text).toBe("Ship");
  await page.keyboard.press("Shift+X");
  await expect(page.getByText("Icon for the selected node")).toBeVisible();
  await page.keyboard.type("rocket");
  await page.keyboard.press("Enter");
  const after = await page.evaluate(() => {
    const n = window.__wc!.scene.ordered().find((e) => e.type === "mindnode" && e.text === "Ship")!;
    return n.type === "mindnode" ? { icon: n.icon, w: n.w, text: n.text } : null;
  });
  expect(after).toMatchObject({ icon: "rocket", text: "Ship" });
  expect(after!.w).toBeGreaterThan(before!.w);
  await page.waitForTimeout(1200);
  await page.reload();
  await page.waitForFunction(() => !!window.__wclib);
  await page
    .getByRole("button", { name: /Untitled board/ })
    .first()
    .click();
  await page.waitForFunction(() => !!window.__wc);
  const icon = await page.evaluate(() => {
    const n = window.__wc!.scene.ordered().find((e) => e.type === "mindnode" && e.text === "Ship");
    return n?.type === "mindnode" ? n.icon : null;
  });
  expect(icon).toBe("rocket");
});
