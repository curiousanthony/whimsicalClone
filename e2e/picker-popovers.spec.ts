import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
}

for (const [mode, key, name] of [
  ["w", "e", "components"],
  ["w", "f", "frames"],
  ["q", "s", "shapes"],
  ["q", "x", "Icons"],
  ["q", "/", "all tools"],
] as const) {
  test(`${name} picker: clicking anywhere on the header row closes it`, async ({ page }) => {
    await newBoard(page);
    await page.keyboard.press(mode);
    await page.keyboard.press(key);
    const panel = page.getByRole("region", { name });
    if (!(await panel.count())) {
      // the All tools panel label may differ; fall back to the visible panel
      await expect(page.locator("section.panel")).toBeVisible();
    }
    const p = (await panel.count()) ? panel : page.locator("section.panel");
    await expect(p).toBeVisible();
    const header = p.locator("header");
    expect(await header.evaluate((el) => getComputedStyle(el).cursor)).toBe("pointer");
    if (name === "Icons") await expect(header).toHaveCSS("display", "flex");
    const hb = (await header.boundingBox())!;
    await page.mouse.move(hb.x + hb.width - 12, hb.y + hb.height / 2);
    await page.mouse.click(hb.x + hb.width - 12, hb.y + hb.height / 2);
    await expect(p).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
  });
}

test("Avatar: changing another toolbar option closes the open icon picker", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("v");
  await page.mouse.click(500, 400);
  await page.keyboard.press("Escape");
  await page.mouse.click(1150, 720);
  const av = await page.evaluate(() => {
    const a = window.__wc!.scene.ordered().find((e) => e.type === "wire")!;
    return { x: a.x, y: a.y, w: a.w, h: a.h };
  });
  await page.mouse.click(av.x + av.w / 2, av.y + av.h / 2);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  const picker = page.locator(".cb-icon-picker");

  await bar.getByRole("button", { name: "Change icon" }).click();
  await expect(picker).toBeVisible();
  await picker.locator("input").first().click();
  await expect(picker).toBeVisible();
  await bar.getByRole("radio", { name: "Dash" }).click();
  await expect(picker).toBeHidden();
  expect(
    await page.evaluate(
      () => (window.__wc!.scene.ordered()[0] as unknown as { fillStyle: string }).fillStyle,
    ),
  ).toBe("dash");

  // the toggle button still closes its own picker
  await bar.getByRole("button", { name: "Change icon" }).click();
  await expect(picker).toBeVisible();
  await bar.getByRole("button", { name: "Change icon" }).click();
  await expect(picker).toBeHidden();

  // opening another menu replaces the icon picker
  await bar.getByRole("button", { name: "Change icon" }).click();
  await expect(picker).toBeVisible();
  await bar.getByRole("button", { name: "Color" }).click();
  await expect(picker).toBeHidden();
  await expect(page.locator(".cb-color-pop")).toBeVisible();
  // and a plain option closes the colour menu
  await bar.getByRole("radio", { name: "Outline" }).click();
  await expect(page.locator(".cb-color-pop")).toBeHidden();
});
