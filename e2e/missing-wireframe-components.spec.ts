import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
}

test("Text, lorem and Text, block: panel placement, switch mode, regenerate, format, convert to text, undo", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");

  const panel = page.locator(".panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator("li button")).toHaveCount(29);

  // Place Text, lorem
  await panel.getByRole("button", { name: "Text, lorem" }).click();
  await page.mouse.click(480, 320);

  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar).toBeVisible();

  const initial = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as { kind?: string; w: number; h: number; seed?: number };
    return { kind: el.kind, w: el.w, h: el.h, seed: el.seed };
  });
  expect(initial.kind).toBe("lorem");
  expect(initial.w).toBe(300);
  expect(initial.h).toBe(100);

  // Double-click does not open text editor
  await page.mouse.dblclick(480, 320);
  await expect(page.locator("textarea")).toHaveCount(0);

  // Enter regenerates content
  await page.keyboard.press("Enter");
  const seedAfterEnter = await page.evaluate(
    () => (window.__wc!.scene.selected()[0] as { seed?: number }).seed,
  );
  expect(seedAfterEnter).not.toBe(initial.seed);

  // Format: Bold, Italic, Center, Switch to Blocks
  await bar.getByRole("button", { name: "Bold" }).click();
  await bar.getByRole("button", { name: "Italic" }).click();
  await bar.getByRole("radio", { name: "Center horizontally" }).click();
  await bar.getByRole("button", { name: "Blocks" }).click();

  const asBlock = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as {
      kind?: string;
      font: { bold: boolean; italic?: boolean; align: string };
    };
    return { kind: el.kind, bold: el.font.bold, italic: el.font.italic, align: el.font.align };
  });
  expect(asBlock).toEqual({ kind: "block", bold: true, italic: true, align: "center" });

  // Convert To Text creates editable TextElement, Undo restores block
  await bar.getByRole("button", { name: "Convert To Text" }).click();
  const converted = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as { type: string; text?: string };
    return { type: el.type, len: (el.text ?? "").length };
  });
  expect(converted.type).toBe("text");
  expect(converted.len).toBeGreaterThan(20);

  await page.keyboard.press("ControlOrMeta+z");
  const restoredKind = await page.evaluate(
    () => (window.__wc!.scene.selected()[0] as { kind?: string }).kind,
  );
  expect(restoredKind).toBe("block");
});

test("Circle, Cross, Overlay, Tooltip, Stars, Video, Map, Tag: shortcuts, controls, save & reload", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");

  // Circle via O
  await page.keyboard.press("o");
  await page.mouse.click(220, 220);
  const circle = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as {
      kind?: string;
      w: number;
      h: number;
      wireShape?: string;
      fillStyle?: string;
    };
    return el;
  });
  expect(circle.kind).toBe("circle");
  expect(circle.w).toBe(120);
  expect(circle.h).toBe(120);
  expect(circle.wireShape).toBe("circle");
  expect(circle.fillStyle).toBe("outline");

  // Cross via S then C
  await page.keyboard.press("s");
  await page.keyboard.press("c");
  await page.mouse.click(460, 220);
  const cross = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as { kind?: string; w: number; h: number };
    return el;
  });
  expect(cross.kind).toBe("cross");
  expect(cross.w).toBe(192);
  expect(cross.h).toBe(96);

  // Map toolbar has only Duplicate and More
  await page.keyboard.press("e");
  await page.locator(".panel").getByRole("button", { name: "Map", exact: true }).click();
  await page.mouse.click(760, 220);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar.locator("button")).toHaveCount(2);

  // Tooltip: immediately editable, Arrow dropdown switches to Top
  await page.keyboard.press("e");
  await page.locator(".panel").getByRole("button", { name: "Tooltip", exact: true }).click();
  await page.mouse.click(260, 440);
  await expect(page.locator("textarea")).toBeVisible();
  await page.keyboard.type("Click to start");
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Arrow" }).click();
  await page.getByRole("menuitemradio", { name: "Top", exact: true }).click();
  const ttArrow = await page.evaluate(
    () => window.__wc!.scene.selected()[0] as { arrowSide?: string; text?: string },
  );
  expect(ttArrow.arrowSide).toBe("top");
  expect(ttArrow.text).toBe("Click to start");

  // Stars: Add label & size XXL
  await page.keyboard.press("e");
  await page.locator(".panel").getByRole("button", { name: "Stars", exact: true }).click();
  await page.mouse.click(500, 440);
  await bar.getByRole("button", { name: "Select size" }).click();
  await page.getByRole("option", { name: "XXL", exact: true }).click();
  await bar.getByRole("button", { name: "Add label" }).click();
  await bar.getByRole("button", { name: "Edit label" }).click();
  await page.keyboard.type("5 stars");
  await page.keyboard.press("Enter");
  const stars = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as {
      kind?: string;
      w: number;
      h: number;
      showLabel?: boolean;
      rating?: number;
    };
    return el;
  });
  expect(stars.kind).toBe("stars");
  expect(stars.w).toBe(201);
  expect(stars.h).toBe(33);
  expect(stars.showLabel).toBe(true);
  expect(stars.rating).toBe(4);

  // Tag: immediately editable, Outline toggle
  await page.keyboard.press("e");
  await page.locator(".panel").getByRole("button", { name: "Tag", exact: true }).click();
  await page.mouse.click(760, 440);
  await expect(page.locator("textarea")).toBeVisible();
  await page.keyboard.type("Design review");
  await page.keyboard.press("Enter");
  await bar.getByRole("radio", { name: "Outline" }).click();
  const tag = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as {
      kind?: string;
      text?: string;
      fillStyle?: string;
      w: number;
    };
    return el;
  });
  expect(tag.kind).toBe("tag");
  expect(tag.text).toBe("Design review");
  expect(tag.fillStyle).toBe("outline");
  expect(tag.w).toBeGreaterThan(80);

  // Overlay & Video
  await page.keyboard.press("e");
  await page.locator(".panel").getByRole("button", { name: "Overlay", exact: true }).click();
  await page.mouse.click(220, 620);

  await page.keyboard.press("e");
  await page.locator(".panel").getByRole("button", { name: "Video", exact: true }).click();
  await page.mouse.click(640, 620);

  // Wait for autosave, reload page, reopen board and verify all placed wire kinds persist
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForFunction(() => !!window.__wc || !!window.__wclib);
  if (await page.evaluate(() => !window.__wc)) {
    await page.locator(".card, [data-board-id]").first().click();
    await page.waitForFunction(() => !!window.__wc);
  }
  const kindsAfterReload = await page.evaluate(() => {
    return Object.values(window.__wc!.scene.data.elements)
      .filter((e) => e.type === "wire")
      .map((e) => (e as { kind: string }).kind)
      .sort();
  });
  expect(kindsAfterReload).toEqual(["circle", "cross", "map", "overlay", "stars", "tag", "tooltip", "video"]);
});
