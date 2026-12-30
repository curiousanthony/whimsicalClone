import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}

/** Screen point for a world point on the canvas. */
const screen = (page: Page, wx: number, wy: number) =>
  page.evaluate(
    ([x, y]) => {
      const c = window.__wc!.camera;
      const r = document.querySelector("canvas")!.getBoundingClientRect();
      return { x: r.left + x! * c.zoom + c.ox, y: r.top + y! * c.zoom + c.oy };
    },
    [wx, wy],
  );

const scene = (page: Page) =>
  page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({
      id: e.id,
      type: e.type,
      x: e.x,
      y: e.y,
      w: e.w,
      h: e.h,
      note: e.note?.markdown ?? null,
      markdown: (e as { markdown?: string }).markdown ?? null,
      start: e.type === "connector" ? e.start.id : undefined,
      end: e.type === "connector" ? e.end.id : undefined,
    })),
  );

/** Two diagram rectangles and standalone notes, placed through the scene. */
async function seed(page: Page) {
  await page.evaluate(() => {
    const ed = window.__wc! as unknown as {
      scene: { transact: (l: string, f: (tx: { add: (e: unknown) => void }) => void) => void };
    };
    const base = {
      rotation: 0,
      groupIds: [],
      locked: false,
      radius: 2,
      font: { size: 15, bold: false, align: "center" },
    };
    const style = { fill: "#ffffff", stroke: "#293845", strokeStyle: "solid", strokeWidth: 2, opacity: 1 };
    const card = { fill: "#ffffff", stroke: "#d5dde5", strokeStyle: "solid", strokeWidth: 1, opacity: 1 };
    ed.scene.transact("seed", (tx) => {
      tx.add({
        ...base,
        id: "a",
        type: "shape",
        shape: "rect",
        x: 400,
        y: 150,
        w: 180,
        h: 90,
        text: "Core Drives",
        style,
      });
      tx.add({
        ...base,
        id: "b",
        type: "shape",
        shape: "rect",
        x: 400,
        y: 400,
        w: 180,
        h: 90,
        text: "Player Types",
        style,
      });
      tx.add({
        ...base,
        id: "n1",
        type: "note",
        x: 120,
        y: 160,
        w: 280,
        h: 48,
        markdown: "# Epic Meaning notes",
        preview: "title",
        style: card,
      });
      tx.add({
        ...base,
        id: "n2",
        type: "note",
        x: 120,
        y: 410,
        w: 280,
        h: 48,
        markdown: "# Bartle types",
        preview: "title",
        style: card,
      });
      tx.add({
        ...base,
        id: "n3",
        type: "note",
        x: 120,
        y: 560,
        w: 280,
        h: 48,
        markdown: "# Marczewski types",
        preview: "title",
        style: card,
      });
    });
  });
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

test("I, the toolbar and All tools arm the Note tool; a click places a title-only card at the cursor", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("i");
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("note");
  const at = await screen(page, 300, 250);
  await page.mouse.click(at.x, at.y);
  let s = await scene(page);
  expect(s).toHaveLength(1);
  expect(s[0]!.type).toBe("note");
  // top-left anchored at the cursor (snapped to the grid)
  expect(Math.abs(s[0]!.x - 300)).toBeLessThanOrEqual(8);
  expect(Math.abs(s[0]!.y - 250)).toBeLessThanOrEqual(8);
  expect(s[0]!.h).toBe(48);
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("select");
  // Placing a standalone note opens the side panel right away so you can type immediately.
  await expect(page.getByTestId("note-panel")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("note-panel")).toBeHidden();
  await page.getByRole("navigation", { name: "Tools" }).getByRole("button", { name: /^Note/ }).click();
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("note");
  const at2 = await screen(page, 300, 420);
  await page.mouse.click(at2.x, at2.y);
  await expect(page.getByTestId("note-panel")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.keyboard.press("/");
  await page.keyboard.type("note");
  await page.getByRole("button", { name: /^Note/ }).last().click();
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("note");
  const at3 = await screen(page, 650, 420);
  await page.mouse.click(at3.x, at3.y);
  s = await scene(page);
  expect(s.filter((e) => e.type === "note")).toHaveLength(3);
  await expect(page.getByTestId("note-panel")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.keyboard.press("ControlOrMeta+z");
  expect((await scene(page)).filter((e) => e.type === "note")).toHaveLength(2);
});

test("panel stays consistent across fresh placement, drag-to-attach and Detach note", async ({ page }) => {
  await newBoard(page);
  // Place a real rectangle to attach onto
  await page.keyboard.press("r");
  const rectAt = await screen(page, 520, 240);
  await page.mouse.click(rectAt.x, rectAt.y);
  await page.keyboard.type("Core Drive 1");
  await page.keyboard.press("Escape");
  const targetShape = (await scene(page)).find((e) => e.type === "shape")!;
  const targetId = targetShape.id;

  // Place a standalone note -> opens immediately in panel, ready to type
  await page.keyboard.press("i");
  const at = await screen(page, 180, 260);
  await page.mouse.click(at.x, at.y);
  const panel = page.getByTestId("note-panel");
  await expect(panel).toBeVisible();
  await page.locator('[data-testid="note-editor"] .ProseMirror').waitFor({ state: "visible" });
  await page.keyboard.type("# Epic Meaning");
  await expect
    .poll(async () => (await scene(page)).find((e) => e.type === "note")?.markdown ?? "")
    .toContain("Epic Meaning");

  const noteCard = (await scene(page)).find((e) => e.type === "note")!;
  expect(noteCard.markdown).toContain("Epic Meaning");

  // Drag the standalone note onto the target shape while panel is open
  await drag(
    page,
    await screen(page, noteCard.x + 80, noteCard.y + 24),
    await screen(page, targetShape.x + targetShape.w / 2, targetShape.y + targetShape.h / 2),
  );
  await expect(panel).toBeVisible();
  expect(await page.evaluate(() => window.__wc!.openNoteId)).toBe(targetId);
  await expect(panel).toContainText("Core Drive 1");
  await expect(panel).toContainText("Epic Meaning");

  // Detach note while panel is open -> panel follows onto the new standalone card
  await page.getByRole("button", { name: "Detach note" }).click();
  await expect(panel).toBeVisible();
  const afterDetach = await scene(page);
  const detached = afterDetach.find((e) => e.type === "note");
  expect(detached).toBeDefined();
  expect(afterDetach.find((e) => e.id === targetId)?.note).toBeNull();
  expect(await page.evaluate(() => window.__wc!.openNoteId)).toBe(detached!.id);
  await expect(panel).toContainText("Standalone note");
  await expect(panel).toContainText("Epic Meaning");
});

test("dragging a standalone note onto an element attaches it; undo restores both; survives reload", async ({
  page,
}) => {
  await newBoard(page);
  await seed(page);
  const from = await screen(page, 200, 184);
  const to = await screen(page, 490, 195);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  expect(await page.evaluate(() => window.__wc!.noteDropTargetId)).toBe("a");
  await page.mouse.up();
  let s = await scene(page);
  expect(s.find((e) => e.id === "n1")).toBeUndefined();
  expect(s.find((e) => e.id === "a")!.note).toBe("# Epic Meaning notes");
  expect(await page.evaluate(() => [...window.__wc!.scene.selection])).toEqual(["a"]);

  await page.keyboard.press("ControlOrMeta+z");
  s = await scene(page);
  expect(s.find((e) => e.id === "n1")).toMatchObject({ x: 120, y: 160 });
  expect(s.find((e) => e.id === "a")!.note).toBeNull();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  expect((await scene(page)).find((e) => e.id === "a")!.note).toBe("# Epic Meaning notes");

  // wait until the note edit is committed and the autosave has written it before reloading
  await expect
    .poll(async () => (await scene(page)).find((e) => e.id === "a")?.note ?? "")
    .toBe("# Epic Meaning notes");
  await expect(page.locator(".status")).toHaveText("Saved");
  await page.reload();
  await page.getByRole("listitem").first().getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => !!window.__wc);
  s = await scene(page);
  expect(s.find((e) => e.id === "n1")).toBeUndefined();
  expect(s.find((e) => e.id === "a")!.note).toBe("# Epic Meaning notes");
});

test("dropping onto an element that already has a note appends it as a new section", async ({ page }) => {
  await newBoard(page);
  await seed(page);
  await drag(page, await screen(page, 200, 434), await screen(page, 490, 445));
  await drag(page, await screen(page, 200, 584), await screen(page, 490, 445));
  const s = await scene(page);
  expect(s.find((e) => e.id === "b")!.note).toBe("# Bartle types\n\n# Marczewski types");
  expect(s.filter((e) => e.type === "note")).toHaveLength(1);
  await page.keyboard.press("ControlOrMeta+z");
  const u = await scene(page);
  expect(u.find((e) => e.id === "b")!.note).toBe("# Bartle types");
  expect(u.find((e) => e.id === "n3")).toMatchObject({ x: 120, y: 560 });
});

test("a note dropped on another note or on empty canvas stays standalone", async ({ page }) => {
  await newBoard(page);
  await seed(page);
  await drag(page, await screen(page, 200, 434), await screen(page, 200, 184));
  let s = await scene(page);
  expect(s.filter((e) => e.type === "note")).toHaveLength(3);
  expect(s.find((e) => e.id === "n1")!.markdown).toBe("# Epic Meaning notes");
  await drag(page, await screen(page, 200, 584), await screen(page, 800, 650));
  s = await scene(page);
  expect(s.filter((e) => e.type === "note")).toHaveLength(3);
});

test("Detach note on the selection bar turns an attached note into a card next to the element", async ({
  page,
}) => {
  await newBoard(page);
  await seed(page);
  await drag(page, await screen(page, 200, 184), await screen(page, 490, 195));
  const onA = await screen(page, 490, 195);
  await page.mouse.click(onA.x, onA.y);
  const btn = page.getByRole("button", { name: "Detach note" });
  await expect(btn).toBeVisible();
  await btn.click();
  let s = await scene(page);
  expect(s.find((e) => e.id === "a")!.note).toBeNull();
  const card = s.find((e) => e.type === "note" && e.markdown === "# Epic Meaning notes");
  expect(card).toBeTruthy();
  expect(card!.x).toBeGreaterThanOrEqual(580);
  await expect(btn).toBeHidden();
  await page.keyboard.press("ControlOrMeta+z");
  s = await scene(page);
  expect(s.find((e) => e.id === "a")!.note).toBe("# Epic Meaning notes");
});

const centerOf = async (page: Page, id: string) =>
  page.evaluate((id) => {
    const ed = window.__wc!;
    const el = ed.scene.get(id)!;
    const c = ed.camera;
    const r = document.querySelector("canvas")!.getBoundingClientRect();
    return { x: r.left + (el.x + el.w / 2) * c.zoom + c.ox, y: r.top + (el.y + el.h / 2) * c.zoom + c.oy };
  }, id);

test("standalone notes resize in width only, duplicate, copy/paste, group, delete and connect", async ({
  page,
}) => {
  await newBoard(page);
  await seed(page);
  await page.mouse.click((await centerOf(page, "n1")).x, (await centerOf(page, "n1")).y);
  // right edge handle: dragging it changes the width, never the height
  const edge = await screen(page, 400, 184);
  await drag(page, edge, { x: edge.x + 80, y: edge.y + 40 });
  const n1 = (await scene(page)).find((e) => e.id === "n1")!;
  expect(n1.w).toBeGreaterThan(330);
  expect(n1.h).toBe(48);
  expect(n1.x).toBe(120);

  await page.keyboard.press("ControlOrMeta+d");
  let s = await scene(page);
  expect(s.filter((e) => e.type === "note")).toHaveLength(4);
  expect(s.filter((e) => e.type === "note" && e.markdown === "# Epic Meaning notes")).toHaveLength(2);
  await page.keyboard.press("ControlOrMeta+z");

  let c = await centerOf(page, "n1");
  await page.mouse.click(c.x, c.y);
  await page.keyboard.press("ControlOrMeta+c");
  await page.keyboard.press("ControlOrMeta+v");
  s = await scene(page);
  expect(s.filter((e) => e.type === "note" && e.markdown === "# Epic Meaning notes")).toHaveLength(2);
  await page.keyboard.press("ControlOrMeta+z");

  // group the note with a shape
  c = await centerOf(page, "n1");
  await page.mouse.click(c.x, c.y);
  const onA = await screen(page, 490, 195);
  await page.keyboard.down("Shift");
  await page.mouse.click(onA.x, onA.y);
  await page.keyboard.up("Shift");
  await page.keyboard.press("ControlOrMeta+g");
  expect(await page.evaluate(() => window.__wc!.scene.get("n1")!.groupIds.length)).toBe(1);
  await page.keyboard.press("ControlOrMeta+Shift+g");
  await page.keyboard.press("Escape");

  // a connector drawn with the Connector tool from the note to the shape attaches to the note
  await page.keyboard.press("c");
  c = await centerOf(page, "n2");
  const onB = await screen(page, 490, 445);
  await drag(page, { x: c.x + 60, y: c.y }, onB);
  s = await scene(page);
  const conn = s.find((e) => e.type === "connector");
  expect(conn).toBeTruthy();
  expect([conn!.start, conn!.end].sort()).toEqual(["b", "n2"]);
  await page.keyboard.press("Escape");

  // dropping the connected note onto its shape moves the connector onto the shape
  c = await centerOf(page, "n2");
  await drag(page, c, onB);
  s = await scene(page);
  expect(s.find((e) => e.id === "n2")).toBeUndefined();
  expect(s.find((e) => e.id === "b")!.note).toBe("# Bartle types");
  // the connector survives and now runs from the shape; its other end is freed, not left on deleted n2
  const connAfter = s.find((e) => e.id === conn!.id);
  expect(connAfter).toBeTruthy();
  expect([connAfter!.start, connAfter!.end]).toContain("b");
  expect([connAfter!.start, connAfter!.end]).not.toContain("n2");
  expect([connAfter!.start, connAfter!.end].filter((x) => x == null)).toHaveLength(1);

  // delete a standalone note
  c = await centerOf(page, "n3");
  await page.mouse.click(c.x, c.y);
  await page.keyboard.press("Backspace");
  s = await scene(page);
  expect(s.find((e) => e.id === "n3")).toBeUndefined();
  await page.keyboard.press("ControlOrMeta+z");
  expect((await scene(page)).find((e) => e.id === "n3")).toBeTruthy();
});

test("a note moved inside a section stays standalone; dropped on the section title it attaches", async ({
  page,
}) => {
  await newBoard(page);
  await seed(page);
  await page.evaluate(() => {
    const ed = window.__wc! as unknown as {
      scene: { transact: (l: string, f: (tx: { add: (e: unknown, i?: number) => void }) => void) => void };
    };
    ed.scene.transact("section", (tx) =>
      tx.add(
        {
          id: "sec",
          type: "section",
          x: 60,
          y: 130,
          w: 360,
          h: 520,
          rotation: 0,
          groupIds: [],
          locked: false,
          text: "Section",
          style: { fill: "#ffffff", stroke: "#293845", strokeStyle: "solid", strokeWidth: 2, opacity: 1 },
        },
        0,
      ),
    );
  });
  // move n1 around inside the section body
  await drag(page, await screen(page, 200, 184), await screen(page, 220, 330));
  let s = await scene(page);
  expect(s.find((e) => e.id === "n1")).toBeTruthy();
  expect(s.find((e) => e.id === "sec")!.note).toBeNull();
  // drop it on the section title band
  const n1 = s.find((e) => e.id === "n1")!;
  await drag(page, await screen(page, n1.x + 40, n1.y + 24), await screen(page, 200, 140));
  s = await scene(page);
  expect(s.find((e) => e.id === "n1")).toBeUndefined();
  expect(s.find((e) => e.id === "sec")!.note).toBe("# Epic Meaning notes");
});
