import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.keyboard.press("w");
}

const drag = async (page: Page, a: [number, number], c: [number, number]) => {
  await page.mouse.move(...a);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++)
    await page.mouse.move(a[0] + ((c[0] - a[0]) * i) / 10, a[1] + ((c[1] - a[1]) * i) / 10);
  await page.mouse.up();
};
const deselect = (page: Page) => page.mouse.click(1150, 720);
const boxes = (page: Page) =>
  page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .map((e) => ({ t: e.type === "wire" ? e.kind : e.type, x: e.x, y: e.y, w: e.w, h: e.h })),
  );

test("wireframe rectangle carries the components inside it; dragging one out releases it", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await drag(page, [200, 150], [560, 560]);
  await deselect(page);
  await page.keyboard.press("b");
  await page.mouse.click(300, 300);
  await page.keyboard.press("Escape");
  await deselect(page);
  await page.keyboard.press("p");
  // top-left lands on the click: keep the 220px-wide input inside the rectangle (right edge 560)
  await page.mouse.click(320, 380);
  await page.keyboard.press("Escape");
  await deselect(page);
  const before = await boxes(page);
  expect(before.map((b) => b.t)).toEqual(["shape", "button", "input"]);

  // drag the card by its empty interior
  await drag(page, [215, 160], [315, 210]);
  let now = await boxes(page);
  for (let i = 0; i < 3; i++) {
    expect(now[i]!.x - before[i]!.x).toBe(100);
    expect(now[i]!.y - before[i]!.y).toBe(50);
  }
  await page.keyboard.press("Control+z");
  expect(await boxes(page)).toEqual(before);

  // drag the button out: it is released
  const btn = before[1]!;
  await drag(page, [btn.x + 20, btn.y + 20], [btn.x + 20 + 600, btn.y + 20]);
  await deselect(page);
  const out = await boxes(page);
  await drag(page, [215, 160], [245, 160]);
  now = await boxes(page);
  expect(now[0]!.x - out[0]!.x).toBe(30);
  expect(now[1]).toEqual(out[1]);
  expect(now[2]!.x - out[2]!.x).toBe(30);
});

test("resizing or deleting a wireframe rectangle leaves what is inside", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await drag(page, [200, 150], [560, 560]);
  await page.mouse.click(215, 160);
  await drag(page, [560, 560], [660, 620]);
  await deselect(page);
  await page.keyboard.press("b");
  await page.mouse.click(300, 300);
  await page.keyboard.press("Escape");
  await deselect(page);
  const before = await boxes(page);
  await page.mouse.click(215, 160);
  await drag(page, [660, 620], [720, 680]);
  let now = await boxes(page);
  expect(now[0]!.w).toBeGreaterThan(before[0]!.w);
  expect(now[1]).toEqual(before[1]);

  await page.keyboard.press("Escape");
  await page.mouse.click(215, 160);
  await page.keyboard.press("Backspace");
  now = await boxes(page);
  expect(now.map((b) => b.t)).toEqual(["button"]);
});
