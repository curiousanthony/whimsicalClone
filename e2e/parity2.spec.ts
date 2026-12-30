import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
}

const cursorOf = (page: Page) =>
  page.locator(".host").evaluate((el) => getComputedStyle(el).cursor || (el as HTMLElement).style.cursor);

test("drawing mode shows Whimsical's cursors (never hidden) and switches per tool", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("h");
  await page.mouse.move(500, 400);
  const marker = await cursorOf(page);
  expect(marker.trim()).not.toBe("none");
  expect(marker).toContain("image/svg+xml");
  expect(marker).toContain("crosshair");
  // still visible while dragging a stroke
  await page.mouse.down();
  await page.mouse.move(560, 420, { steps: 4 });
  const dragging = await cursorOf(page);
  expect(dragging.trim()).not.toBe("none");
  expect(dragging).toBe(marker);
  await page.mouse.up();

  await page.keyboard.press("Shift+H");
  const highlighter = await cursorOf(page);
  expect(highlighter).toContain("image/svg+xml");
  expect(highlighter).not.toBe(marker);

  await page.keyboard.press("e");
  const eraser = await cursorOf(page);
  expect(eraser).toContain("image/svg+xml");
  expect(eraser).toContain("14 14");
  expect(eraser).not.toBe(marker);

  await page.keyboard.press("s");
  const lasso = await cursorOf(page);
  expect(lasso).toContain("image/svg+xml");
  expect(lasso.trim()).not.toBe("none");
  expect(new Set([marker, highlighter, eraser, lasso]).size).toBe(4);
});

test("diagram shapes use Whimsical's default look and take typing straight away", async ({ page }) => {
  await newBoard(page);
  for (const [k, x, y] of [
    ["r", 300, 250],
    ["u", 560, 250],
    ["o", 780, 250],
    ["d", 1000, 250],
  ] as const) {
    await page.keyboard.press(k);
    await page.mouse.click(x, y);
    await expect(page.getByTestId("text-editor")).toBeFocused();
    await expect(page.getByTestId("text-editor")).toHaveAttribute("placeholder", "Add text");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("text-editor")).toHaveCount(0);
  }
  const shapes = await page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({
      shape: (e as { shape?: string }).shape,
      w: e.w,
      h: e.h,
      radius: (e as { radius?: number }).radius,
      style: e.style,
      font: (e as { font?: { size: number } }).font,
    })),
  );
  expect(shapes.map((s) => [s.shape, s.w, s.h])).toEqual([
    ["rect", 192, 96],
    ["pill", 192, 96],
    ["oval", 144, 144],
    ["diamond", 192, 144],
  ]);
  for (const s of shapes) {
    expect(s.style).toMatchObject({ fill: "#ffffff", stroke: "#c4cfda", strokeWidth: 2 });
    expect(s.font?.size).toBe(18);
  }
  expect(shapes[0]!.radius).toBe(2);
});

test("quick-add triggers stay on a selected shape, preview on hover, click adds, drag connects", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(360, 300);
  await page.keyboard.press("Escape");
  const a = await page.evaluate(() => {
    const e = window.__wc!.scene.ordered()[0]!;
    return { id: e.id, x: e.x, y: e.y, w: e.w, h: e.h };
  });
  // mouse far away: the selected shape still has its triggers
  await page.mouse.move(1100, 720);
  expect(await page.evaluate(() => window.__wc!.triggerHost)).toBe(a.id);

  const rx = a.x + a.w;
  const my = a.y + a.h / 2;
  // move from the shape onto the right trigger (just outside the edge)
  await page.mouse.move(a.x + a.w / 2, my);
  await page.mouse.move(rx + 5, my, { steps: 6 });
  expect(await page.evaluate(() => window.__wc!.hoverDot)).toBe("right");
  expect(await page.evaluate(() => !!window.__wc!.quickAddPreview())).toBe(true);
  expect(await cursorOf(page)).toBe("pointer");

  await page.mouse.click(rx + 5, my);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.type("Next");
  await page.keyboard.press("Escape");
  const after = await page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({
      type: e.type,
      x: e.x,
      text: (e as { text?: string }).text,
      style: e.style,
      end: (e as { end?: { id: string | null } }).end,
    })),
  );
  expect(after.filter((e) => e.type === "shape")).toHaveLength(2);
  const added = after.filter((e) => e.type === "shape")[1]!;
  expect(added.x).toBe(a.x + a.w + 96);
  expect(added.text).toBe("Next");
  const conn = after.find((e) => e.type === "connector")!;
  expect(conn.style).toMatchObject({ stroke: "#798897", strokeWidth: 4 });

  // drag from the first shape's bottom trigger onto empty canvas: loose connector + label editing
  await page.mouse.click(a.x + 20, a.y + 20);
  await page.mouse.move(a.x + a.w / 2, a.y + a.h + 4);
  await page.mouse.down();
  await page.mouse.move(a.x + a.w / 2 + 60, a.y + a.h + 160, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId("text-editor")).toBeFocused();
  const conns = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "connector")
      .map((e) => (e as unknown as { end: { id: string | null } }).end.id),
  );
  expect(conns).toHaveLength(2);
  expect(conns).toContain(null);
  expect(
    await page.evaluate(() => window.__wc!.scene.ordered().filter((e) => e.type === "shape").length),
  ).toBe(2);
});

test("wireframe frames picker and components match Whimsical", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("f");
  const panel = page.getByRole("region", { name: "frames" });
  await expect(panel).toBeVisible();
  for (const label of ["Plain", "Window", "iPhone", "Android", "Tablet", "Watch", "iPhone Duo"]) {
    const text = panel.getByText(label, { exact: true });
    await expect(text).toBeVisible();
    const icon = text.locator("..").locator("svg");
    await expect(icon).toBeVisible();
    const iconBox = (await icon.boundingBox())!;
    const textBox = (await text.boundingBox())!;
    expect(iconBox.x + iconBox.width).toBeLessThan(textBox.x);
    expect(Math.abs(iconBox.y + iconBox.height / 2 - (textBox.y + textBox.height / 2))).toBeLessThan(2);
  }
  await page.keyboard.press("2");
  expect(await page.evaluate(() => window.__wc!.tool)).toBe("frame:window");
  await page.mouse.move(300, 150);
  await page.mouse.click(300, 150);
  await page.keyboard.press("f");
  await page.keyboard.press("3");
  await page.mouse.click(640, 560);
  const frames = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "frame")
      .map((e) => [(e as { device?: string }).device, e.x, e.y, e.w, e.h])
      .sort(),
  );
  expect(frames).toEqual([
    // frames are placed centred on the click (Whimsical)
    ["iphone", 640 - 216, 560 - 446, 432, 892],
    ["window", 300 - 540, 150 - 480, 1080, 960],
  ]);

  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
  await page.keyboard.press("b");
  await page.mouse.click(300, 600);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("p");
  await page.mouse.click(450, 600);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("e");
  await page
    .getByRole("region", { name: "components" })
    .getByRole("button", { name: /Checkbox/ })
    .click();
  await page.mouse.move(650, 600);
  await expect(page.locator("nav[aria-label='Drawing tools']")).toHaveCount(0);
  await page.mouse.click(650, 600);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  // picking a component returns to the normal toolbar after placing it
  await expect(page.getByRole("button", { name: "Components" })).toBeVisible();
  await page.keyboard.press("r");
  await page.mouse.click(850, 620);
  await expect(page.getByTestId("text-editor")).toHaveCount(0);
  const comps = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "wire" || e.type === "shape")
      .map((e) => [e.type === "wire" ? (e as { kind?: string }).kind : "rect", e.w, e.h, e.style.stroke]),
  );
  expect(comps).toEqual([
    ["button", 88, 40, expect.any(String)],
    ["input", 220, 40, expect.any(String)],
    ["checkbox", 108, 26, expect.any(String)],
    ["rect", 240, 168, "#c4cfda"],
  ]);
});

test("renaming a board from its title, the title menu and Home persists", async ({ page }) => {
  await newBoard(page);
  // click the title itself: inline rename with the current name selected
  await page.getByRole("button", { name: "Rename board" }).click();
  const input = page.getByRole("textbox", { name: "Board name" });
  await expect(input).toBeFocused();
  expect(await input.evaluate((e: HTMLInputElement) => [e.selectionStart, e.selectionEnd])).toEqual([0, 14]);
  await page.keyboard.type("Client onboarding");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Rename board" })).toHaveText("Client onboarding");
  expect(await page.evaluate(() => window.__wclib!.boards[0]!.name)).toBe("Client onboarding");

  // Escape cancels
  await page.getByRole("button", { name: "Rename board" }).click();
  await page.keyboard.type("Nope");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Rename board" })).toHaveText("Client onboarding");

  // title menu ▸ Rename, then click away saves
  await page.getByRole("button", { name: "Board menu" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(input).toBeFocused();
  await page.keyboard.type("Menu rename");
  await page.mouse.click(900, 600);
  await expect(page.getByRole("button", { name: "Rename board" })).toHaveText("Menu rename");

  await page.getByRole("button", { name: "Back to home" }).click();
  const card = page.getByRole("listitem", { name: "Menu rename" });
  await expect(card).toBeVisible();

  // Home ▸ Rename
  await card.getByRole("button", { name: "Board actions" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const home = page.getByRole("textbox", { name: "Board name" });
  await expect(home).toBeFocused();
  await page.keyboard.type("Home rename");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listitem", { name: "Home rename" })).toBeVisible();

  await page.reload();
  await page.waitForFunction(() => !!window.__wclib);
  await expect(page.getByRole("listitem", { name: "Home rename" })).toBeVisible();
  await page.getByRole("listitem", { name: "Home rename" }).getByRole("button", { name: /^Open/ }).click();
  await expect(page.getByRole("button", { name: "Rename board" })).toHaveText("Home rename");
});
