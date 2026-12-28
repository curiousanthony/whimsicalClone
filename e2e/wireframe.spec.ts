import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}
const types = (page: Page) =>
  page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .map((e) => (e.type === "wire" ? "wire:" + e.kind : e.type))
      .sort(),
  );

test("wireframe mode: W swaps the toolbar, frame + components from keys and panel, Q returns, reload keeps it", async ({
  page,
}) => {
  await newBoard(page);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 0.5, ox: 0, oy: 0 }));
  await page.keyboard.press("w");
  await expect(page.getByRole("button", { name: "Components" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Shapes" })).toHaveCount(0);
  await page.keyboard.press("f");
  await page.keyboard.press("3"); // iPhone
  await page.mouse.click(640, 460);
  await page.keyboard.press("Escape");
  await page.keyboard.press("b");
  await page.mouse.click(640, 560);
  // a placed button starts editing its label straight away
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Sign in");
  await page.keyboard.press("Escape");
  await page.keyboard.press("p");
  await page.mouse.click(640, 620);
  // a placed text input starts editing its label straight away
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: /Checkbox/ }).click();
  await page.mouse.click(640, 680);
  // a placed checkbox starts editing its label straight away
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  expect(await types(page)).toEqual(["frame", "wire:button", "wire:checkbox", "wire:input"]);
  // the button sits inside the frame and moves with it (drag by the title)
  const before = await page.evaluate(() => window.__wc!.scene.ordered().find((e) => e.type === "wire")!.x);
  const title = await page.evaluate(() => {
    const e = window.__wc!;
    const f = e.scene.ordered().find((x) => x.type === "frame")!;
    const c = e.camera;
    return { x: (f.x + 20) * c.zoom + c.ox, y: (f.y - 10) * c.zoom + c.oy };
  });
  await page.mouse.move(title.x, title.y);
  await page.mouse.down();
  await page.mouse.move(title.x + 50, title.y, { steps: 5 });
  await page.mouse.move(title.x + 100, title.y, { steps: 5 });
  await page.mouse.up();
  const after = await page.evaluate(() => window.__wc!.scene.ordered().find((e) => e.type === "wire")!.x);
  expect(after - before).toBe(200); // 100 screen px at 50 %
  await page.getByRole("radio", { name: "Tablet" }).click();
  expect(await page.evaluate(() => window.__wc!.scene.ordered().find((e) => e.type === "frame")!.w)).toBe(
    820,
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("q");
  await expect(page.getByRole("button", { name: "Shapes" })).toBeVisible();

  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  await page.reload();
  await page.getByRole("listitem", { name: "Untitled board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => window.__wc?.scene.size === 4);
  expect(await types(page)).toEqual(["frame", "wire:button", "wire:checkbox", "wire:input"]);
  const label = await page.evaluate(() =>
    window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "button")!,
  );
  expect(label.type === "wire" && label.text).toBe("Sign in");
});
