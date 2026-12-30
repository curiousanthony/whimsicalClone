import { expect, test, type Page } from "@playwright/test";

async function seedBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.evaluate(async () => {
    const lib = window.__wclib!;
    const base = {
      rotation: 0,
      groupIds: [],
      locked: false,
      style: { fill: "#ffffff", stroke: "#293845", strokeStyle: "solid", strokeWidth: 2, opacity: 1 },
    };
    const withNote = {
      ...base,
      id: "s-note",
      type: "shape",
      shape: "rect",
      x: 120,
      y: 120,
      w: 180,
      h: 90,
      radius: 2,
      text: "Player Types",
      note: { markdown: "# Player Types\n\nBadge opened me!", pinned: false },
    };
    const plain = {
      ...base,
      id: "s-plain",
      type: "shape",
      shape: "rect",
      x: 380,
      y: 120,
      w: 180,
      h: 90,
      radius: 2,
      text: "Core Drives",
    };
    const card = {
      ...base,
      id: "n-card",
      type: "note",
      x: 120,
      y: 280,
      w: 280,
      h: 48,
      markdown: "# Standalone reading list\n\nOpened from card",
      preview: "title",
      style: { ...base.style, stroke: "#d5dde5", strokeWidth: 1 },
    };
    const conn = {
      ...base,
      id: "c1",
      type: "connector",
      x: 300,
      y: 165,
      w: 80,
      h: 0,
      start: { id: "s-note", side: "right", x: 300, y: 165 },
      end: { id: "s-plain", side: "left", x: 380, y: 165 },
      routing: "straight",
      arrowStart: "none",
      arrowEnd: "arrow",
      text: "",
      jump: true,
      hopStyle: "gap",
      points: [
        { x: 300, y: 165 },
        { x: 380, y: 165 },
      ],
      style: { ...base.style, stroke: "#5c6c7c", strokeWidth: 4 },
    };
    await lib.createBoard({
      name: "Badges board",
      scene: {
        elements: { "s-note": withNote, "s-plain": plain, "n-card": card, c1: conn },
        order: ["s-note", "s-plain", "n-card", "c1"],
      } as never,
    });
  });
  await page.reload();
  await page.getByRole("listitem", { name: "Badges board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);
}

async function screenPt(page: Page, id: string, where: "badge" | "center") {
  return page.evaluate(
    ({ id, where }) => {
      const ed = window.__wc!;
      const el = ed.scene.get(id)!;
      const c = ed.camera;
      const r = document.querySelector("canvas")!.getBoundingClientRect();
      if (where === "badge") {
        return { x: r.left + el.x * c.zoom + c.ox - 2, y: r.top + el.y * c.zoom + c.oy - 2 };
      }
      return {
        x: r.left + (el.x + el.w / 2) * c.zoom + c.ox,
        y: r.top + (el.y + el.h / 2) * c.zoom + c.oy,
      };
    },
    { id, where },
  );
}

test("hovering and clicking a note badge opens its note without breaking dragging the shape", async ({
  page,
}) => {
  await seedBoard(page);

  // Hover badge -> hover state & pointer cursor
  const badge = await screenPt(page, "s-note", "badge");
  await page.mouse.move(badge.x, badge.y);
  expect(await page.evaluate(() => window.__wc!.hoverNoteBadgeId)).toBe("s-note");
  expect(await page.evaluate(() => window.__wc!.cursor)).toBe("pointer");

  // Click badge -> opens note in side panel
  await page.mouse.click(badge.x, badge.y);
  const panel = page.getByTestId("note-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".ProseMirror")).toContainText("Badge opened me!");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // Dragging the shape by its center still moves it normally without opening the panel
  const center = await screenPt(page, "s-note", "center");
  const x0 = await page.evaluate(() => window.__wc!.scene.get("s-note")!.x);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 50, center.y + 30, { steps: 6 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.__wc!.scene.get("s-note")!.x)).toBeGreaterThan(x0 + 20);
  await expect(panel).toBeHidden();
});

test("⌘⇧M, context menu (Add/Open/Remove), standalone note opening, connector refusal, and shortcut sheet", async ({
  page,
}) => {
  await seedBoard(page);

  // Select plain shape and press ⌘⇧M -> creates note & opens panel
  const plainCenter = await screenPt(page, "s-plain", "center");
  await page.mouse.click(plainCenter.x, plainCenter.y);
  await page.keyboard.press("ControlOrMeta+Shift+M");
  const panel = page.getByTestId("note-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Core Drives");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // Right-click s-plain -> shows Open note and Remove note
  await page.mouse.click(plainCenter.x, plainCenter.y, { button: "right" });
  await expect(page.getByRole("menuitem", { name: /Open note/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Remove note/ })).toBeVisible();
  await page.getByRole("menuitem", { name: /Remove note/ }).click();
  expect(await page.evaluate(() => window.__wc!.scene.get("s-plain")!.note)).toBeUndefined();

  // Right-click s-plain again -> now shows Add note, not Remove note
  await page.mouse.click(plainCenter.x, plainCenter.y, { button: "right" });
  await expect(page.getByRole("menuitem", { name: /Add note/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Remove note/ })).toHaveCount(0);
  await page.getByRole("menuitem", { name: /Add note/ }).click();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");

  // Double-click standalone note card -> opens it in the panel
  const cardCenter = await screenPt(page, "n-card", "center");
  await page.mouse.dblclick(cardCenter.x, cardCenter.y);
  await expect(panel).toBeVisible();
  await expect(panel.locator(".ProseMirror")).toContainText("Opened from card");
  await page.keyboard.press("Escape");

  // Right-click connector -> no note actions
  const connPt = await screenPt(page, "c1", "center");
  await page.mouse.click(connPt.x, connPt.y, { button: "right" });
  await expect(page.getByRole("menuitem", { name: /Add note|Open note|Remove note/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Shortcut sheet (?) includes Add / open note
  await page.keyboard.press("Shift+?");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Add / open note");
});

test("a note badge painted over a neighbouring link badge opens the note, not the link", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.evaluate(async () => {
    const lib = window.__wclib!;
    const base = {
      rotation: 0,
      groupIds: [],
      locked: false,
      style: { fill: "#ffffff", stroke: "#293845", strokeStyle: "solid", strokeWidth: 2, opacity: 1 },
    };
    // Link badge of "linked" sits at (-4 + 100 + 2, 100 - 2) = (98, 98);
    // note badge of "noted" sits at (100 - 2, 100 - 2) = (98, 98).
    const linked = {
      ...base,
      id: "linked",
      type: "shape",
      shape: "rect",
      x: -4,
      y: 100,
      w: 100,
      h: 80,
      radius: 2,
      text: "Linked",
      link: "https://example.com/",
    };
    const noted = {
      ...base,
      id: "noted",
      type: "shape",
      shape: "rect",
      x: 100,
      y: 100,
      w: 160,
      h: 80,
      radius: 2,
      text: "Noted",
      note: { markdown: "# Noted\n\nOpened from the overlapping badge", pinned: false },
    };
    await lib.createBoard({
      name: "Overlap board",
      scene: { elements: { linked, noted }, order: ["linked", "noted"] } as never,
    });
  });
  await page.reload();
  await page.getByRole("listitem", { name: "Overlap board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);

  const opened: string[] = [];
  context.on("page", (p) => opened.push(p.url()));
  const hit = await page.evaluate(() => {
    const ed = window.__wc!;
    const c = ed.camera;
    const r = document.querySelector("canvas")!.getBoundingClientRect();
    const q = { x: 98 * c.zoom + c.ox, y: 98 * c.zoom + c.oy };
    return {
      page: { x: r.left + q.x, y: r.top + q.y },
      link: ed.linkAt(q),
      note: ed.noteBadgeAt(q),
    };
  });
  expect(hit.link).toBe("https://example.com/");
  expect(hit.note).toBe("noted");
  const pt = hit.page;
  await page.mouse.click(pt.x, pt.y);
  const panel = page.getByTestId("note-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".ProseMirror")).toContainText("Opened from the overlapping badge");
  expect(opened).toEqual([]);
});
