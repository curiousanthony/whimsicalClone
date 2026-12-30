import { expect, test, type Page } from "@playwright/test";

async function ready(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
}

/** A board with an attached note, a linked shape that also has a note, and a standalone note. */
async function seed(page: Page) {
  return page.evaluate(async () => {
    const lib = window.__wclib!;
    const shape = {
      id: "shape-note",
      type: "shape",
      shape: "rect",
      x: 80,
      y: 80,
      w: 180,
      h: 90,
      rotation: 0,
      groupIds: [],
      locked: false,
      radius: 2,
      text: "Player Types",
      link: "https://whimsical.com",
      note: { markdown: "# Five Player Types\n\n- **Players** like to win", pinned: false },
      style: { fill: "#ffffff", stroke: "#293845", strokeStyle: "solid", strokeWidth: 2, opacity: 1 },
    };
    const plain = {
      ...shape,
      id: "shape-plain",
      x: 340,
      text: "No note",
      link: undefined,
      note: undefined,
    };
    const card = {
      id: "note-card",
      type: "note",
      x: 80,
      y: 240,
      w: 280,
      h: 48,
      rotation: 0,
      groupIds: [],
      locked: false,
      markdown: "# Octalysis reading list\n\nHidden quokka detail",
      preview: "title",
      style: { fill: "#ffffff", stroke: "#d5dde5", strokeStyle: "solid", strokeWidth: 1, opacity: 1 },
    };
    const entry = await lib.createBoard({
      name: "Notes board",
      scene: {
        elements: { "shape-note": shape, "shape-plain": plain, "note-card": card },
        order: ["shape-note", "shape-plain", "note-card"],
      } as never,
    });
    return entry.id;
  });
}

test("standalone notes and note badges are drawn, and notes survive reload", async ({ page }) => {
  await ready(page);
  await seed(page);
  await page.reload();
  await page.getByRole("listitem", { name: "Notes board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);
  const types = await page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({ id: e.id, type: e.type, note: e.note?.markdown ?? null })),
  );
  expect(types.find((e) => e.id === "note-card")?.type).toBe("note");
  expect(types.find((e) => e.id === "shape-note")?.note).toContain("Five Player Types");

  // the standalone card paints white, distinct from the #f3f5f8 canvas background
  const { cardRgb, bgRgb } = await page.evaluate(() => {
    const canvas = document.querySelector("canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const ed = window.__wc!;
    const el = ed.scene.get("note-card")!;
    const c = ed.camera;
    const x = Math.round((el.x + el.w - 16) * c.zoom + c.ox);
    const y = Math.round((el.y + el.h / 2) * c.zoom + c.oy);
    const cd = ctx.getImageData(x, y, 1, 1).data;
    const bd = ctx.getImageData(2, 2, 1, 1).data;
    return { cardRgb: [cd[0], cd[1], cd[2]], bgRgb: [bd[0], bd[1], bd[2]] };
  });
  expect(cardRgb).not.toEqual(bgRgb);
  expect(cardRgb[0]).toBeGreaterThanOrEqual(250);
  expect(cardRgb[1]).toBeGreaterThanOrEqual(250);
  expect(cardRgb[2]).toBeGreaterThanOrEqual(250);

  await page.reload();
  await page.getByRole("listitem", { name: "Notes board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => window.__wc?.scene.size === 3);
  const md = await page.evaluate(
    () => (window.__wc!.scene.get("note-card") as { markdown: string }).markdown,
  );
  expect(md).toContain("Octalysis reading list");
});

test("⌘J finds a board by text inside a note", async ({ page }) => {
  await ready(page);
  await seed(page);
  await page.evaluate(async () => {
    await window.__wclib!.createBoard({ name: "Other board" });
  });
  await page.reload();
  await page.keyboard.press("ControlOrMeta+j");
  await page.keyboard.type("quokka");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("listitem", { name: "Notes board" })).toBeVisible();
});

test("a standalone note can be selected and moved, and undo restores it", async ({ page }) => {
  await ready(page);
  await seed(page);
  await page.reload();
  await page.getByRole("listitem", { name: "Notes board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);
  const pt = await page.evaluate(() => {
    const ed = window.__wc!;
    const el = ed.scene.get("note-card")!;
    const c = ed.camera;
    const canvas = document.querySelector("canvas")!.getBoundingClientRect();
    return {
      x: canvas.left + (el.x + el.w / 2) * c.zoom + c.ox,
      y: canvas.top + (el.y + el.h / 2) * c.zoom + c.oy,
    };
  });
  await page.mouse.click(pt.x, pt.y);
  const selected = await page.evaluate(() => [...window.__wc!.scene.selection]);
  expect(selected).toEqual(["note-card"]);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.move(pt.x + 60, pt.y + 40, { steps: 6 });
  await page.mouse.up();
  const moved = await page.evaluate(() => window.__wc!.scene.get("note-card")!.x);
  expect(moved).toBeGreaterThan(100);
  await page.keyboard.press("ControlOrMeta+z");
  const back = await page.evaluate(() => window.__wc!.scene.get("note-card")!.x);
  expect(back).toBe(80);
});
