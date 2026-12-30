import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
}

const cursorOf = (page: Page) =>
  page.locator(".host").evaluate((el) => getComputedStyle(el).cursor || (el as HTMLElement).style.cursor);

test("Text, lorem preview keeps its text while the mouse moves", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  await page
    .getByRole("region", { name: "components" })
    .getByRole("button", { name: /Text, lorem/ })
    .click();
  const seeds: unknown[] = [];
  for (const [x, y] of [
    [400, 300],
    [620, 380],
    [830, 520],
  ]) {
    await page.mouse.move(x!, y!);
    seeds.push(
      await page.evaluate(() => (window.__wc!.placementGhost() as unknown as { seed: number }).seed),
    );
  }
  expect(new Set(seeds).size).toBe(1);
  await page.mouse.click(830, 520);
  expect(
    await page.evaluate(() => (window.__wc!.scene.ordered()[0] as unknown as { seed: number }).seed),
  ).toBe(seeds[0]);
});

test("wireframe components show no connection dots; diagram shapes still do", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  for (const [key, kind] of [
    ["b", "button"],
    ["p", "input"],
    ["v", "avatar"],
  ]) {
    await page.keyboard.press(key!);
    await page.mouse.click(kind === "button" ? 300 : kind === "input" ? 600 : 950, 300);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
  await page.mouse.click(1150, 720);
  const wires = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "wire")
      .map((e) => ({ id: e.id, x: e.x, y: e.y, w: e.w, h: e.h })),
  );
  expect(wires).toHaveLength(3);
  for (const w of wires) {
    await page.mouse.move(w.x + w.w / 2, w.y + w.h / 2);
    expect(await page.evaluate(() => window.__wc!.triggerHost)).toBeNull();
    await page.mouse.click(w.x + w.w / 2, w.y + w.h / 2);
    await page.keyboard.press("Escape");
    await page.mouse.move(w.x + w.w + 6, w.y + w.h / 2);
    expect(await page.evaluate(() => window.__wc!.triggerHost)).toBeNull();
    await page.mouse.click(1150, 720);
  }
  await page.keyboard.press("q");
  await page.keyboard.press("r");
  await page.mouse.click(600, 560);
  await page.keyboard.press("Escape");
  const shape = await page.evaluate(() => {
    const s = window.__wc!.scene.ordered().find((e) => e.type === "shape")!;
    return { id: s.id, x: s.x, y: s.y, w: s.w, h: s.h };
  });
  // Hovering unselected diagram shape shows no connection dots (Whimsical section 19)
  await page.mouse.click(1150, 720);
  await page.mouse.move(shape.x + shape.w / 2, shape.y + shape.h / 2);
  expect(await page.evaluate(() => window.__wc!.triggerHost)).toBeNull();
  // Selecting the diagram shape shows its 4 connection dots
  await page.mouse.click(shape.x + shape.w / 2, shape.y + shape.h / 2);
  expect(await page.evaluate(() => window.__wc!.triggerHost)).toBe(shape.id);
});

test("a section can be dragged from its title tab and from its body", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press(".");
  await page.mouse.click(500, 350);
  await page.keyboard.press("Escape");
  await page.mouse.click(1150, 720);
  const sec = () =>
    page.evaluate(() => {
      const s = window.__wc!.scene.ordered().find((e) => e.type === "section")!;
      return { x: s.x, y: s.y };
    });
  const start = await sec();
  const dragBy = async (x: number, y: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y + 20, { steps: 6 });
    await page.mouse.move(x + 60, y + 40, { steps: 6 });
    await page.mouse.up();
  };
  await dragBy(start.x + 15, start.y - 10);
  const afterTab = await sec();
  expect(afterTab.x - start.x).toBeGreaterThan(40);
  expect(afterTab.y - start.y).toBeGreaterThan(20);
  await page.mouse.click(1150, 720);
  await dragBy(afterTab.x + 300, afterTab.y + 200);
  const afterBody = await sec();
  expect(afterBody.x - afterTab.x).toBeGreaterThan(40);
  expect(afterBody.y - afterTab.y).toBeGreaterThan(20);
});

test("component labels show they are editable and edit from anywhere on the label", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("p");
  await page.mouse.click(500, 400);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.mouse.click(1150, 720);
  const input = () =>
    page.evaluate(() => {
      const s = window.__wc!.scene.ordered().find((e) => e.type === "wire")!;
      return { id: s.id, x: s.x, y: s.y, w: s.w };
    });
  let inp = await input();
  await page.mouse.click(inp.x + 20, inp.y + 10);
  await page.getByRole("toolbar", { name: "Selection" }).getByRole("button", { name: "Add label" }).click();
  await page.mouse.click(1150, 720);
  inp = await input();

  // toolbar sits above the label, with Whimsical's 20 px gap to the top of the label
  await page.mouse.click(inp.x + 20, inp.y + 10);
  const bar = (await page.getByRole("toolbar", { name: "Selection" }).boundingBox())!;
  expect(Math.round(inp.y - 24 - (bar.y + bar.height))).toBe(20);

  // the bottom of the label, where the top resize handles used to win, still edits
  await page.mouse.click(1150, 720);
  await page.mouse.click(inp.x + inp.w / 2, inp.y - 5);
  expect(await page.evaluate(() => window.__wc!.editingId)).toBeNull();
  expect(await page.evaluate(() => [...window.__wc!.scene.selection])).toEqual([inp.id]);
  await page.mouse.click(inp.x + inp.w / 2, inp.y - 5);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Escape");
  await page.mouse.click(1150, 720);

  await page.mouse.move(inp.x + inp.w - 10, inp.y - 12);
  expect(await page.evaluate(() => window.__wc!.hoverLabel)).toBe(inp.id);
  expect(await cursorOf(page)).toBe("text");

  await page.mouse.click(inp.x + inp.w - 10, inp.y - 12);
  expect(await page.evaluate(() => [...window.__wc!.scene.selection])).toEqual([inp.id]);
  await page.mouse.click(inp.x + inp.w - 10, inp.y - 12);
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Email");
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(() => (window.__wc!.scene.ordered()[0] as unknown as { label: string }).label),
  ).toBe("Email");
});

test("labeled component near the top of the screen puts the toolbar below the component", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("p");
  await page.mouse.click(500, 130);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.mouse.click(1150, 720);
  const inp = await page.evaluate(() => {
    const s = window.__wc!.scene.ordered().find((e) => e.type === "wire")!;
    return { id: s.id, x: s.x, y: s.y, h: s.h };
  });
  await page.mouse.click(inp.x + 20, inp.y + 10);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await bar.getByRole("button", { name: "Add label" }).click();
  await page.mouse.click(1150, 720);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
  await page.mouse.click(inp.x + 20, inp.y + 10);
  await expect(bar).toBeVisible();
  const bb = (await bar.boundingBox())!;
  expect(bb.y).toBeGreaterThanOrEqual(inp.y + inp.h + 27);
});
