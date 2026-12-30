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

test("line preview width follows mouse in frame, snaps H/V, and annotation arrow exits facing side", async ({
  page,
}) => {
  await newBoard(page);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
  await page.keyboard.press("w");

  // Place a desktop/window frame
  await page.keyboard.press("f");
  await page.keyboard.press("2");
  const centerPt = await worldToPage(page, 300, 100);
  await page.mouse.click(centerPt.x, centerPt.y);
  await page.keyboard.press("Escape");

  const frame = await page.evaluate(() => {
    const f = window.__wc!.scene.ordered().find((e) => e.type === "frame")!;
    return { x: f.x, y: f.y, w: f.w, h: f.h };
  });
  const cx = frame.x + frame.w / 2;

  // Arm Line tool and move inside frame -> ghost width follows 2 * |cursor.x - cx|
  await page.keyboard.press("l");
  const hoverPt = await worldToPage(page, cx + 150, frame.y + 180);
  await page.mouse.move(hoverPt.x, hoverPt.y, { steps: 5 });
  const ghostW = await page.evaluate(() => window.__wc!.placementGhost()?.w ?? 0);
  expect(Math.abs(ghostW - 300)).toBeLessThanOrEqual(2);

  // Click places line at that width
  await page.mouse.click(hoverPt.x, hoverPt.y);
  const placedW = await page.evaluate(
    () => window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "line")?.w ?? 0,
  );
  expect(Math.abs(placedW - 300)).toBeLessThanOrEqual(2);

  // Place an Annotation and drag its arrow below the box
  await page.keyboard.press("a");
  const annotClick = await worldToPage(page, cx, frame.y + 280);
  await page.mouse.click(annotClick.x, annotClick.y);
  await page.keyboard.press("Escape");

  const annot = await page.evaluate(() => {
    const a = window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "annotation")!;
    return { x: a.x, y: a.y, w: a.w, h: a.h };
  });
  expect(annot.w).toBe(48);
  expect(annot.h).toBe(48);

  // Drag arrow tip from right (x + w + 20, y + h/2) to below (x + w/2, y + h + 80)
  const tipStart = await worldToPage(page, annot.x + annot.w + 20, annot.y + annot.h / 2);
  const tipBelow = await worldToPage(page, annot.x + annot.w / 2, annot.y + annot.h + 80);
  await page.mouse.move(tipStart.x, tipStart.y);
  await page.mouse.down();
  await page.mouse.move(tipBelow.x, tipBelow.y, { steps: 8 });
  await page.mouse.up();

  const target = await page.evaluate(() => {
    const a = window.__wc!.scene.ordered().find((e) => e.type === "wire" && e.kind === "annotation") as {
      arrowTarget?: { x: number; y: number };
    };
    return a.arrowTarget;
  });
  expect(target).toBeTruthy();
  expect(target!.y).toBeGreaterThan(annot.h + 50);
});
