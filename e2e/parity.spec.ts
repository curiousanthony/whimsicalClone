import { expect, test, type Page } from "@playwright/test";

const mod = process.platform === "darwin" ? "Meta" : "Control";

async function newBoard(page: Page) {
  await page.addInitScript(() => Object.defineProperty(navigator, "platform", { get: () => "MacIntel" }));
  await page.goto("/");
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}
const els = (page: Page) =>
  page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({
      type: e.type,
      text: (e as { text?: string }).text ?? "",
      kind: (e as { kind?: string }).kind,
    })),
  );

test("Components replaces the toolbar with a focused search; Esc brings the toolbar back", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.getByRole("button", { name: "Components" }).click();
  const search = page.getByRole("textbox", { name: "Search components" });
  await expect(search).toBeFocused();
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeHidden();
  await page.keyboard.type("check");
  await page.keyboard.press("Enter");
  // the checkbox follows the cursor as a placement preview, and the panel gives way to the toolbar
  await page.mouse.move(600, 400, { steps: 4 });
  expect(await page.evaluate(() => window.__wc!.placementGhost()?.type)).toBe("wire");
  await expect(page.getByRole("region", { name: "components" })).toHaveCount(0);
  await page.mouse.click(600, 400);
  expect((await els(page)).some((e) => e.kind === "checkbox")).toBe(true);
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
  // a placed checkbox starts editing its label; leave editing before the shortcut
  await page.keyboard.press("Escape");
  // Esc in the search closes the panel
  await page.keyboard.press("e");
  await expect(page.getByRole("textbox", { name: "Search components" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
});

test("Icons replaces the toolbar too, and the picked icon follows the cursor", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("x");
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeHidden();
  await expect(page.getByPlaceholder("Search icons")).toBeFocused();
  await page.keyboard.type("rocket");
  await page.keyboard.press("Enter");
  await page.mouse.move(500, 400, { steps: 4 });
  expect(await page.evaluate(() => window.__wc!.placementGhost()?.type)).toBe("icon");
  await page.mouse.click(500, 400);
  expect((await els(page)).map((e) => e.type)).toEqual(["icon"]);
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
});

test("a new rectangle in diagram mode takes typing straight away", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(400, 300);
  await page.keyboard.type("Sign up");
  await page.keyboard.press("Escape");
  expect(await els(page)).toEqual([{ type: "shape", text: "Sign up", kind: undefined }]);
});

test("right-click ▸ Delete keeping connections and Copy as ▸ PNG", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await newBoard(page);
  for (const [x, t] of [
    [250, "A"],
    [550, "B"],
    [850, "C"],
  ] as const) {
    await page.keyboard.press("r");
    await page.mouse.click(x, 300);
    await page.keyboard.type(t);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
  await page.evaluate(() => {
    const e = window.__wc!;
    const s = e.scene.ordered();
    e.scene.transact("arrows", (tx) => {
      for (const [a, b] of [
        [0, 1],
        [1, 2],
      ] as const) {
        const A = s[a]!,
          B = s[b]!;
        tx.add({
          id: crypto.randomUUID(),
          type: "connector",
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          rotation: 0,
          groupIds: [],
          locked: false,
          style: {
            fill: "transparent",
            stroke: "#4a5a69",
            strokeStyle: "solid",
            strokeWidth: 1.5,
            opacity: 1,
          },
          start: { id: A.id, side: "right", x: A.x + A.w, y: A.y + A.h / 2 },
          end: { id: B.id, side: "left", x: B.x, y: B.y + B.h / 2 },
          routing: "elbow",
          arrowStart: "none",
          arrowEnd: "arrow",
          text: "",
          points: [
            { x: A.x + A.w, y: A.y + A.h / 2 },
            { x: B.x, y: B.y + B.h / 2 },
          ],
        });
      }
    });
  });
  await page.mouse.click(550, 300, { button: "right" });
  await page.getByRole("menuitem", { name: /^Copy as/ }).hover();
  await page.getByRole("menuitem", { name: /^PNG/ }).first().click();
  await expect(page.getByText("Image copied to the clipboard")).toBeVisible();
  const type = await page.evaluate(async () => (await navigator.clipboard.read())[0]!.types.join());
  expect(type).toContain("image/png");
  await page.mouse.click(550, 300, { button: "right" });
  await page.getByRole("menuitem", { name: /Delete keeping connections/ }).click();
  const after = await page.evaluate(() => {
    const e = window.__wc!;
    const text = (id: string | null) => (id ? (e.scene.get(id) as { text: string }).text : "");
    return e.scene
      .ordered()
      .filter((x) => x.type === "connector")
      .map(
        (c) =>
          text((c as { start: { id: string } }).start.id) + ">" + text((c as { end: { id: string } }).end.id),
      );
  });
  expect(after).toEqual(["A>C"]);
});

test("right-click the canvas ▸ Paste as ▸ Mind map; the mind map menu folds a branch", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await newBoard(page);
  await page.evaluate(() => navigator.clipboard.writeText("Trip\n  Book train\n  Pack\n    Passport"));
  await page.mouse.click(200, 300, { button: "right" });
  await page.getByRole("menuitem", { name: /^Paste as/ }).hover();
  await page.getByRole("menuitem", { name: /^Mind map/ }).click();
  await expect.poll(async () => (await els(page)).filter((e) => e.type === "mindnode").length).toBe(4);
  const pack = await page.evaluate(() => {
    const e = window.__wc!;
    const n = e.scene.ordered().find((x) => (x as { text?: string }).text === "Pack")!;
    return { x: (n.x + 8) * e.camera.zoom + e.camera.ox, y: (n.y + n.h / 2) * e.camera.zoom + e.camera.oy };
  });
  await page.mouse.click(pack.x, pack.y, { button: "right" });
  // Whimsical's mind map menu has no Collapse item: folding lives on the branch toolbar (Ctrl+/).
  await expect(page.getByRole("menuitem", { name: /^Delete keeping connections/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Add child/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.mouse.click(pack.x, pack.y);
  if (await page.evaluate(() => !!window.__wc!.editingId)) await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Collapse branch" }).click();
  expect(
    await page.evaluate(
      () => window.__wc!.scene.ordered().filter((x) => (x as { hidden?: boolean }).hidden).length,
    ),
  ).toBe(1);
  void mod;
});
