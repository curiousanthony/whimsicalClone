import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}

test("sizing constraints, Button Fill/Outline/Link heights, and Dropdown options stay visible after deselect", async ({
  page,
}) => {
  await newBoard(page);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
  await page.keyboard.press("w");

  // 1. Place a Button -> switch to Outline (40px) and Link (24px)
  await page.keyboard.press("b");
  await page.mouse.click(300, 260);
  await page.keyboard.press("Escape");

  await page.getByRole("radio", { name: "Outline" }).click();
  let btnH = await page.evaluate(
    () => window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "button")!.h,
  );
  expect(btnH).toBe(40);

  await page.getByRole("radio", { name: "Link" }).click();
  btnH = await page.evaluate(
    () => window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "button")!.h,
  );
  expect(btnH).toBe(24);

  // 2. Place a Dropdown, add options Apple / Banana / Cherry, deselect -> options remain visible
  await page.evaluate(() => {
    const ed = window.__wc!;
    ed.setTool("wire:dropdown");
  });
  await page.mouse.click(560, 260);
  // Enter edit mode on the dropdown
  await page.keyboard.press("Enter");
  const ddEditor = page.getByTestId("dropdown-editor");
  await expect(ddEditor).toBeVisible();
  const firstInput = ddEditor.locator("input").first();
  await firstInput.fill("Apple");
  await page.getByTestId("dropdown-add-option").click();
  await ddEditor.locator("input").nth(1).fill("Banana");
  await page.getByTestId("dropdown-add-option").click();
  await ddEditor.locator("input").nth(2).fill("Cherry");
  // Click empty canvas to deselect
  await page.mouse.click(900, 600);
  await expect(ddEditor).toHaveCount(0);

  const ddOpts = await page.evaluate(() => {
    const dd = window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "dropdown") as {
      dropdownOptions?: string[];
    };
    return dd.dropdownOptions;
  });
  expect(ddOpts).toEqual(["Apple", "Banana", "Cherry"]);

  // Verify the canvas actually paints the option rows below the dropdown after deselecting
  await expect
    .poll(() =>
      page.evaluate(() => {
        const dd = window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "dropdown")!;
        const canvas = document.querySelector("canvas")!;
        const ctx = canvas.getContext("2d")!;
        const dpr = window.devicePixelRatio || 1;
        const x = Math.round((dd.x + 8) * dpr);
        const y = Math.round((dd.y + dd.h + 8) * dpr);
        const w = Math.round((dd.w - 16) * dpr);
        const h = Math.round(40 * dpr);
        const data = ctx.getImageData(x, y, w, h).data;
        let darkPixels = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i]! < 200 || data[i + 1]! < 200 || data[i + 2]! < 200) darkPixels++;
        }
        return darkPixels;
      }),
    )
    .toBeGreaterThan(20);
});
