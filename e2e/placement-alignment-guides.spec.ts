import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}

async function worldToPage(page: Page, wx: number, wy: number) {
  return page.evaluate(
    ({ x, y }) => {
      const c = window.__wc!.camera;
      const rect = document.querySelector("canvas")!.getBoundingClientRect();
      return { x: rect.left + x * c.zoom + c.ox, y: rect.top + y * c.zoom + c.oy };
    },
    { x: wx, y: wy },
  );
}

test("alignment guides show before placement and click snaps to them", async ({ page }) => {
  await newBoard(page);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));

  // Place first rectangle (top-left anchored at 400, 260)
  await page.keyboard.press("r");
  const p1 = await worldToPage(page, 400, 260);
  await page.mouse.click(p1.x, p1.y);
  await page.keyboard.press("Escape");

  const first = await page.evaluate(() => {
    const r = window.__wc!.scene.ordered()[0]!;
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  });
  const cx = first.x + first.w / 2;

  // Arm Rectangle tool again and hover 3px off first's left edge -> guides appear
  await page.keyboard.press("r");
  const p2 = await worldToPage(page, first.x + 3, first.y + 220);
  await page.mouse.move(p2.x, p2.y, { steps: 6 });

  const guides = await page.evaluate(() => window.__wc!.placementGuides());
  expect(
    guides.some((g) => g.axis === "x" && (Math.abs(g.at - cx) < 1 || Math.abs(g.at - first.x) < 1)),
  ).toBe(true);

  // Click -> placed rect snaps to exact left edge (and center X) of first rect
  await page.mouse.click(p2.x, p2.y);
  await page.keyboard.press("Escape");
  const second = await page.evaluate(() => {
    const list = window.__wc!.scene.ordered();
    const r = list[list.length - 1]!;
    return { x: r.x, w: r.w };
  });
  expect(Math.abs(second.x - first.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(second.x + second.w / 2 - cx)).toBeLessThanOrEqual(1);
});
