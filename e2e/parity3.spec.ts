import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
}

test("equal spacing: dragging a third rectangle snaps and shows spacing guides", async ({ page }) => {
  await newBoard(page);
  // create three rectangles with the rectangle tool
  const place = async (x: number, y: number) => {
    await page.keyboard.press("r");
    await page.mouse.click(x, y);
    await page.keyboard.press("Escape");
  };
  await place(250, 350);
  await place(520, 350);
  await place(800, 420);
  const [a, b, c] = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "shape")
      .map((e) => ({ id: e.id, x: e.x, y: e.y, w: e.w, h: e.h })),
  );
  const gap = b!.x - (a!.x + a!.w);
  // drag c so its left edge is 4px short of the equal gap
  const targetX = b!.x + b!.w + gap - 4;
  const dx = targetX - c!.x;
  const dy = b!.y - c!.y;
  await page.mouse.click(c!.x + 20, c!.y + 20);
  await page.mouse.move(c!.x + 20, c!.y + 20);
  await page.mouse.down();
  await page.mouse.move(c!.x + 20 + dx / 2, c!.y + 20 + dy / 2, { steps: 5 });
  await page.mouse.move(c!.x + 20 + dx, c!.y + 20 + dy, { steps: 5 });
  const guides = await page.evaluate(() => window.__wc!.guides);
  expect(guides.filter((g) => g.spacing)).toHaveLength(2);
  await page.screenshot({ path: "docs/media/parity-2/22-equal-spacing-guides.png" });
  await page.mouse.up();
  const moved = await page.evaluate((id) => window.__wc!.scene.get(id)!, c!.id);
  expect(moved.x - (b!.x + b!.w)).toBe(gap);
  expect(moved.y).toBe(b!.y);
});

test("quick-add tree branch: right trigger stacks siblings below, bottom trigger branches sideways", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(300, 250);
  await page.keyboard.press("Escape");
  const s = await page.evaluate(() => {
    const e = window.__wc!.scene.ordered()[0]!;
    return { id: e.id, x: e.x, y: e.y, w: e.w, h: e.h };
  });
  const shapes = () =>
    page.evaluate(() =>
      window
        .__wc!.scene.ordered()
        .filter((e) => e.type === "shape")
        .map((e) => ({ id: e.id, x: e.x, y: e.y, w: e.w, h: e.h })),
    );
  const selectHost = async () => {
    await page.keyboard.press("Escape");
    await page.mouse.click(s.x + s.w / 2, s.y + s.h / 2);
  };
  // first right click: straight
  await page.mouse.move(s.x + s.w + 5, s.y + s.h / 2);
  await page.mouse.click(s.x + s.w + 5, s.y + s.h / 2);
  await page.keyboard.press("Escape");
  await selectHost();
  await page.mouse.move(s.x + s.w / 2, s.y + s.h / 2);
  await page.mouse.move(s.x + s.w + 5, s.y + s.h / 2, { steps: 6 });
  expect(await page.evaluate(() => window.__wc!.hoverDot)).toBe("right");
  const pv = await page.evaluate(() => {
    const p = window.__wc!.quickAddPreview()!;
    return { branched: p.branched, x: p.ghost!.x, y: p.ghost!.y };
  });
  const all = await shapes();
  const first = all[1]!;
  expect(pv.branched).toBe(true);
  expect(pv.x).toBe(first.x);
  expect(pv.y).toBe(first.y + first.h + 56);
  await page.screenshot({ path: "docs/media/parity-2/23-quick-add-right-branch-preview.png" });
  await page.mouse.click(s.x + s.w + 5, s.y + s.h / 2);
  await page.keyboard.press("Escape");
  const after = await shapes();
  expect(after).toHaveLength(3);
  expect([after[2]!.x, after[2]!.y]).toEqual([pv.x, pv.y]);
  await page.mouse.move(1100, 750);
  await page.screenshot({ path: "docs/media/parity-2/24-quick-add-right-branch-placed.png" });

  // bottom trigger on a fresh board area: use the lower branch shape? use a new shape below
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
  await page.mouse.click(900, 200);
  await page.keyboard.press("Escape");
  const t = (await shapes())[3]!;
  await page.mouse.click(t.x + t.w / 2, t.y + t.h / 2);
  await page.mouse.click(t.x + t.w / 2, t.y + t.h + 5);
  await page.keyboard.press("Escape");
  await page.mouse.click(t.x + t.w / 2, t.y + t.h / 2);
  await page.mouse.move(t.x + t.w / 2, t.y + t.h + 5, { steps: 4 });
  expect(await page.evaluate(() => window.__wc!.hoverDot)).toBe("bottom");
  const pb = await page.evaluate(() => {
    const p = window.__wc!.quickAddPreview()!;
    return { branched: p.branched, x: p.ghost!.x, y: p.ghost!.y };
  });
  const below = (await shapes())[4]!;
  expect(pb.branched).toBe(true);
  expect(pb.x).toBe(below.x + below.w + 56);
  expect(pb.y).toBe(below.y);
  await page.screenshot({ path: "docs/media/parity-2/25-quick-add-bottom-branch-preview.png" });
  await page.mouse.click(t.x + t.w / 2, t.y + t.h + 5);
  await page.keyboard.press("Escape");
  const placed = (await shapes())[5]!;
  expect([placed.x, placed.y]).toEqual([pb.x, pb.y]);
});

test("double-clicking a connector edits its label, and the line breaks around the label", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(300, 400);
  await page.keyboard.press("Escape");
  const a = await page.evaluate(() => {
    const e = window.__wc!.scene.ordered()[0]!;
    return { id: e.id, x: e.x, y: e.y, w: e.w, h: e.h };
  });
  await page.mouse.click(a.x + 20, a.y + 20);
  await page.mouse.move(a.x + a.w + 5, a.y + a.h / 2);
  await page.mouse.click(a.x + a.w + 5, a.y + a.h / 2);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const mx = a.x + a.w + 48;
  const my = a.y + a.h / 2;
  await page.mouse.dblclick(mx, my);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await expect(page.getByTestId("text-editor")).toHaveAttribute("placeholder", "Add text");
  await page.screenshot({ path: "docs/media/parity-2/26-connector-label-editing.png" });
  await page.keyboard.type("Test");
  await page.keyboard.press("Escape");
  const conn = await page.evaluate(
    () => window.__wc!.scene.ordered().find((e) => e.type === "connector") as unknown as { text: string },
  );
  expect(conn.text).toBe("Test");
  await page.mouse.move(1100, 750);
  await page.screenshot({ path: "docs/media/parity-2/27-connector-label-gap.png" });
  // the line is not painted through the label: pixels across the gap are canvas, not a continuous stroke
  const lightCount = await page.evaluate(
    ([x, y]) => {
      const cv = document.querySelector<HTMLCanvasElement>("[data-testid='board-canvas']")!;
      const ctx = cv.getContext("2d")!;
      let light = 0;
      for (let dx = -16; dx <= 16; dx += 2) {
        const d = ctx.getImageData(
          Math.round((x + dx) * devicePixelRatio),
          Math.round(y * devicePixelRatio),
          1,
          1,
        ).data;
        if (d[0]! > 220 && d[1]! > 220 && d[2]! > 220) light++;
      }
      return light;
    },
    [mx, my],
  );
  expect(lightCount).toBeGreaterThan(5);
});

test("shape and connector selection bars match Whimsical's controls", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(400, 400);
  await page.keyboard.press("Escape");
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar).toBeVisible();
  for (const name of [
    "Add text",
    "Change shape",
    "Color",
    "Fill",
    "Outline",
    "Dash",
    "Transparent",
    "Add icon",
    "Rotate",
    "Duplicate",
    "More",
  ]) {
    await expect(
      bar.getByRole("button", { name, exact: true }).or(bar.getByRole("radio", { name, exact: true })),
    ).toBeVisible();
  }
  await bar.getByRole("button", { name: "Color", exact: true }).click();
  await page.getByRole("button", { name: "Add custom color" }).click();
  const hexInput = page.getByRole("textbox", { name: "Custom colour hex" });
  await expect(hexInput).toBeVisible();
  await hexInput.fill("#FF8800");
  await page.getByRole("button", { name: "Save" }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.style.stroke.toLowerCase())).toBe(
    "#ff8800",
  );
  await bar.getByRole("button", { name: "More", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Selection actions" });
  for (const name of [
    "Copy",
    "Copy as…",
    "Cut",
    "Delete",
    "Delete keeping connections",
    "Copy style",
    "Paste style",
    "Save as default style",
    "Arrange",
    "Align",
    "Lock",
    "Wrap in section",
    "Snap to grid",
    "Set as board thumbnail",
  ]) {
    const re = new RegExp("^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    await expect(menu.getByRole("menuitem", { name: re }).first()).toBeVisible();
  }
  await expect(menu.getByText("Add comment")).toHaveCount(0);
  await page.screenshot({ path: "docs/media/parity-2/29-shape-selection-more-menu.png" });
  await page.keyboard.press("Escape");

  // connector bar
  const a = await page.evaluate(() => window.__wc!.scene.ordered()[0]!);
  await page.mouse.click(a.x + 20, a.y + 20);
  await page.mouse.move(a.x + a.w + 5, a.y + a.h / 2);
  await page.mouse.click(a.x + a.w + 5, a.y + a.h / 2);
  await page.keyboard.press("Escape");
  const conn = await page.evaluate(() => window.__wc!.scene.ordered().find((e) => e.type === "connector")!);
  await page.keyboard.press("Escape");
  await page.mouse.click(conn.x + conn.w / 2 || 0, conn.y + conn.h / 2);
  const selType = await page.evaluate(() => window.__wc!.scene.selected()[0]?.type);
  expect(selType).toBe("connector");
  for (const name of [
    "Add text",
    "Color",
    "Outline",
    "Dash",
    "Fill",
    "From endpoint",
    "Swap endpoints",
    "To endpoint",
    "Line hops",
    "Elbow",
    "Add like this",
    "More",
  ]) {
    await expect(
      bar.getByRole("button", { name, exact: true }).or(bar.getByRole("radio", { name, exact: true })),
    ).toBeVisible();
  }
  await bar.getByRole("radio", { name: "Fill", exact: true }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.style.strokeWidth)).toBe(20);
  await page.screenshot({ path: "docs/media/parity-2/30-connector-selection-bar.png" });
  await page.keyboard.press("Escape");
  await page.mouse.click(a.x + 20, a.y + 20);
  await bar.getByRole("button", { name: "Rotate" }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.rotation)).toBe(90);
});

test("wireframe components get colour and prop controls, frames preview and land with their top-left corner at the cursor", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("f");
  await page.keyboard.press("2");
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 0.5, ox: 0, oy: 0 }));
  await page.mouse.move(700, 420);
  await page.screenshot({ path: "docs/media/parity-2/18-window-frame-placement-preview.png" });
  const ghost = await page.evaluate(() => window.__wc!.placementGhost()!);
  expect(ghost.x).toBe(1400);
  expect(ghost.y).toBe(840);
  await page.mouse.click(700, 420);
  const frame = await page.evaluate(() => window.__wc!.scene.ordered().find((e) => e.type === "frame")!);
  expect(frame.x).toBe(1400);
  expect(frame.y).toBe(840);

  await page.keyboard.press("b");
  await page.mouse.click(700, 420);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  // the button hangs from the click, so its middle is down-right of (700, 420)
  await page.mouse.click(720, 430);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar.getByRole("button", { name: "Colour" })).toBeVisible();
  await expect(bar.getByRole("radio", { name: "Fill" })).toBeVisible();
  await expect(bar.getByRole("radio", { name: "Outline" })).toBeVisible();
  await bar.getByRole("button", { name: "Colour" }).click();
  await page.getByRole("option", { name: "Blue", exact: true }).click();
  const btn = await page.evaluate(() => window.__wc!.scene.ordered().find((e) => e.type === "wire")!);
  expect(btn.style.stroke).toBe("#2987d7");
  await page.screenshot({ path: "docs/media/parity-2/31-wireframe-button-colour.png" });

  // Solid / Outline changes the button fill
  await bar.getByRole("radio", { name: "Outline" }).click();
  expect(
    await page.evaluate(
      () =>
        (window.__wc!.scene.ordered().find((e) => e.type === "wire") as unknown as { variant?: string })
          .variant,
    ),
  ).toBe("outline");
  await bar.getByRole("radio", { name: "Fill" }).click();
  await page.waitForTimeout(150);
  const blue = await page.evaluate(() => {
    const e = window.__wc!;
    const b = e.scene.ordered().find((x) => x.type === "wire")!;
    const c = e.camera;
    const x = Math.round(((b.x + 12) * c.zoom + c.ox) * devicePixelRatio);
    const y = Math.round(((b.y + b.h / 2) * c.zoom + c.oy) * devicePixelRatio);
    const cv = document.querySelector<HTMLCanvasElement>("[data-testid='board-canvas']")!;
    const d = cv.getContext("2d")!.getImageData(x - 2, y - 2, 5, 5).data;
    let best = [d[0], d[1], d[2]];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 2] - d[i] > best[2] - best[0]) best = [d[i], d[i + 1], d[i + 2]];
    }
    return best;
  });
  // blue fill, not the default grey
  expect(blue[2]).toBeGreaterThan(blue[0] + 40);

  // checkbox: colour + Checked state
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await panel.getByRole("button", { name: /Checkbox/ }).click();
  await page.mouse.click(860, 520);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const cbScreen = await page.evaluate(() => {
    const e = window.__wc!;
    const b = e.scene.ordered().find((x) => x.type === "wire" && x.kind === "checkbox")!;
    const c = e.camera;
    return { x: (b.x + 8) * c.zoom + c.ox, y: (b.y + b.h / 2) * c.zoom + c.oy };
  });
  await page.mouse.click(cbScreen.x + 30, cbScreen.y);
  // wireframe components no longer have quick-add dots, so this click selects the checkbox
  // instead of landing on its top trigger; leave edit mode only if one is open
  if (await page.evaluate(() => !!window.__wc!.editingId)) await page.keyboard.press("Escape");
  await expect(bar.getByRole("button", { name: "Color" })).toBeVisible();
  await bar.getByRole("button", { name: "Edit text" }).click();
  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemradio", { name: "Selected" }).click();
  await bar.getByRole("button", { name: "Finish editing" }).click();
  expect(
    await page.evaluate(
      () =>
        (
          window
            .__wc!.scene.selected()
            .find((x) => x.type === "wire" && x.kind === "checkbox") as unknown as {
            checked: boolean;
          }
        ).checked,
    ),
  ).toBe(true);
  await bar.getByRole("button", { name: "Color" }).click();
  await page.getByRole("button", { name: "Add custom color" }).click();
  await page.getByLabel("Custom colour hex").fill("#e5484d");
  await page.getByRole("button", { name: "Save" }).click();
  expect(
    await page.evaluate(
      () =>
        window.__wc!.scene.selected().find((x) => x.type === "wire" && x.kind === "checkbox")!.style.stroke,
    ),
  ).toBe("#e5484d");
  await page.keyboard.press("Escape");
  await page.screenshot({ path: "docs/media/parity-2/32-wireframe-checkbox-colour-checked.png" });

  // iPhone frame preview is the real frame, hanging from the cursor by its top-left corner, and lands there
  await page.keyboard.press("Escape");
  await page.keyboard.press("w");
  await page.keyboard.press("f");
  await page.keyboard.press("3");
  await page.mouse.move(980, 360);
  const iphone = await page.evaluate(() => window.__wc!.placementGhost()!);
  expect(iphone.type).toBe("frame");
  expect((iphone as unknown as { device: string }).device).toBe("iphone");
  expect(iphone.x).toBe(1960);
  expect(iphone.y).toBe(720);
  await page.screenshot({ path: "docs/media/parity-2/33-iphone-frame-placement-preview.png" });
  await page.mouse.click(980, 360);
  const placed = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "frame")
      .map((f) => ({
        device: (f as unknown as { device: string }).device,
        cx: f.x,
        cy: f.y,
      })),
  );
  const phone = placed.find((f) => f.device === "iphone")!;
  expect(phone.cx).toBe(1960);
  expect(phone.cy).toBe(720);

  await page.keyboard.press("Escape");
  await page.keyboard.press("w");
  await page.keyboard.press("f");
  await page.screenshot({ path: "docs/media/parity-2/17-frames-picker.png" });
});
