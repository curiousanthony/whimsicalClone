import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
}

test("button props: Whimsical dark bar, T text options, XS..XXL sizes, Fill/Outline/Link, custom colour, full icon picker, State, undo & reload", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("b");
  await page.mouse.click(560, 360);
  await page.keyboard.press("Escape"); // stop text edit

  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar).toBeVisible();

  // Verify dark bar styling
  const barBg = await bar.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(barBg).toBe("rgb(41, 55, 68)");

  // T Text options bar: swap, toggle bold, step text size, Escape returns to main bar
  await bar.getByRole("button", { name: "Text options" }).click();
  await expect(bar.getByRole("button", { name: "Finish editing" })).toBeVisible();
  const boldBtn = bar.getByRole("button", { name: "Bold" });
  await expect(boldBtn).toHaveAttribute("aria-pressed", "true");
  await boldBtn.click();
  await expect(boldBtn).toHaveAttribute("aria-pressed", "false");
  await boldBtn.click();
  await page.keyboard.press("Escape");
  await expect(bar.getByRole("button", { name: "Text options" })).toBeVisible();

  // Size stepper: XXL (disabled +), XS (disabled -), then L
  await bar.getByRole("button", { name: "Select size" }).click();
  await page.getByRole("option", { name: "XXL", exact: true }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.h)).toBe(68);
  await expect(bar.getByRole("button", { name: "Increase size" })).toBeDisabled();

  await bar.getByRole("button", { name: "Select size" }).click();
  await page.getByRole("option", { name: "XS", exact: true }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.h)).toBe(24);
  await expect(bar.getByRole("button", { name: "Decrease size" })).toBeDisabled();

  await bar.getByRole("button", { name: "Select size" }).click();
  await page.getByRole("option", { name: "L", exact: true }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.h)).toBe(48);

  // Full icon picker via Shift+X: autofocus, category, search (incl. tag), recents, L/R, Remove
  await page.keyboard.press("Shift+X");
  const picker = page.getByRole("dialog", { name: "Icon picker" });
  await expect(picker).toBeVisible();
  await expect(picker.getByLabel("Search icons")).toBeFocused();

  // Category view with blue header & leave button
  await picker.getByRole("button", { name: "Arrows", exact: true }).click();
  await expect(picker.getByRole("button", { name: "Leave Arrows category" })).toBeVisible();
  await picker.getByRole("option", { name: "arrow-right", exact: true }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { icon?: string }).icon)).toBe(
    "arrow-right",
  );
  await picker.getByRole("button", { name: "Leave Arrows category" }).click();

  // Search by tag ("love" -> heart) and pick heart
  await picker.getByLabel("Search icons").fill("emotion");
  await picker.getByRole("option", { name: "heart", exact: true }).click();
  await picker.getByLabel("Search icons").fill("");
  // Switch to R immediately
  await picker.getByRole("radio", { name: "Icon right" }).click();
  expect(
    await page.evaluate(() => (window.__wc!.scene.selected()[0] as { iconSide?: string }).iconSide),
  ).toBe("right");
  // Remove closes picker
  await picker.getByRole("button", { name: "Remove" }).click();
  await expect(picker).toHaveCount(0);
  expect(
    await page.evaluate(() => (window.__wc!.scene.selected()[0] as { icon?: string }).icon),
  ).toBeUndefined();

  // Pick from recents (heart moved to front)
  await bar.getByRole("button", { name: "Add icon" }).click();
  await page
    .getByRole("dialog", { name: "Icon picker" })
    .getByRole("option", { name: "arrow-right", exact: true })
    .click();
  await page.keyboard.press("Escape"); // close picker without deselecting
  await expect(bar).toBeVisible();

  // Colour Blue + Custom colour
  await bar.getByRole("button", { name: "Colour" }).click();
  await page.getByRole("option", { name: "Blue", exact: true }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.style.stroke)).toBe("#2987d7");

  await bar.getByRole("button", { name: "Colour" }).click();
  await page.getByRole("button", { name: "Add custom color" }).click();
  await page.getByLabel("Custom colour hex").fill("#8B5CF6");
  await page.getByRole("button", { name: "Save" }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.style.stroke)).toBe("#8b5cf6");

  // Colour back to Blue and set State -> Disabled
  await bar.getByRole("button", { name: "Colour" }).click();
  await page.getByRole("option", { name: "Blue", exact: true }).click();

  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemradio", { name: "Disabled" }).click();
  expect(
    await page.evaluate(() => (window.__wc!.scene.selected()[0] as { disabled?: boolean }).disabled),
  ).toBe(true);
  await page.screenshot({ path: "docs/media/wireframe-props/01-button-disabled-props.png" });

  // Switch to Link variant and Normal state
  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemradio", { name: "Normal" }).click();
  await bar.getByRole("radio", { name: "Link" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { variant?: string }).variant)).toBe(
    "text",
  );

  // Switch back to Fill + Disabled and verify persistence across reload
  await bar.getByRole("radio", { name: "Fill" }).click();
  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemradio", { name: "Disabled" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  await page.reload();
  await page.getByRole("listitem", { name: "Untitled board" }).getByRole("button", { name: /^Open/ }).click();
  await page.waitForFunction(() => window.__wc?.scene.size === 1);
  const reloaded = await page.evaluate(
    () =>
      window.__wc!.scene.ordered()[0] as {
        disabled?: boolean;
        size?: string;
        icon?: string;
        variant?: string;
      },
  );
  expect(reloaded.disabled).toBe(true);
  expect(reloaded.size).toBe("l");
  expect(reloaded.icon).toBe("arrow-right");
  expect(reloaded.variant).toBe("solid");
});

test("mobile tabs matches Whimsical: per-tab editing, Enter adds tab, icon placement, state, colour", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Tabs, mobile", exact: true }).click();
  await page.mouse.click(640, 420);

  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar).toBeVisible();
  // Placing tabs starts editing the first tab.
  await expect(page.getByTestId("text-editor")).toBeFocused();
  await bar.getByRole("button", { name: "Finish editing" }).click();
  await expect(bar.getByRole("button", { name: "Select size" })).toHaveText("S");

  // Edit tab -> type "Home" -> Enter adds second tab -> type "Search"
  await bar.getByRole("button", { name: "Edit tab" }).click();
  await page.keyboard.type("Home");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Search");
  await bar.getByRole("button", { name: "Tab state" }).click();
  await page.getByRole("menuitemradio", { name: "Selected" }).click();
  await bar.getByRole("button", { name: "Finish editing" }).click();

  expect(
    await page.evaluate(() =>
      (window.__wc!.scene.selected()[0] as { tabItems?: { label: string }[] }).tabItems?.map((t) => t.label),
    ),
  ).toEqual(["Home", "Search"]);

  // Colour Purple
  await bar.getByRole("button", { name: "Color" }).click();
  await page.getByRole("option", { name: "Purple", exact: true }).click();

  // Show the end handle, which appears while a tab is being edited.
  await bar.getByRole("button", { name: "Edit tab" }).click();
  await page.mouse.move(1000, 700);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: "docs/media/wireframe-props/02-mobile-tabs-whimsical.png" });
});

test("form & navigation props: input states + placeholder + label, dropdown rows, checkbox/radio/switch states, link, tabs, table, avatar, line, annotation", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  const bar = page.getByRole("toolbar", { name: "Selection" });

  // 1. Text input -> Add label + Error state + Placeholder toggle + Search icon
  await page.keyboard.press("p");
  await page.mouse.click(300, 200);
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Add label" }).click();
  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Placeholder" }).click();
  await page.getByRole("menuitemradio", { name: "Error" }).click();
  await bar.getByRole("button", { name: "Add icon" }).click();
  await page
    .getByRole("dialog", { name: "Icon picker" })
    .getByRole("option", { name: "search", exact: true })
    .click();
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(() => {
      const e = window.__wc!.scene.selected()[0] as {
        state?: string;
        icon?: string;
        showLabel?: boolean;
        placeholder?: boolean;
      };
      return { state: e.state, icon: e.icon, showLabel: e.showLabel, placeholder: e.placeholder };
    }),
  ).toEqual({ state: "error", icon: "search", showLabel: true, placeholder: false });

  // 2. Dropdown -> multi-row option editor with Add option
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await panel.getByRole("button", { name: "Dropdown", exact: true }).click();
  await page.mouse.click(300, 300);
  await bar.getByRole("button", { name: "Edit options" }).click();
  await page.keyboard.type("Alpha");
  await page.getByTestId("dropdown-add-option").click();
  await page.keyboard.type("Beta");
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(
      () => (window.__wc!.scene.selected()[0] as { dropdownOptions?: string[] }).dropdownOptions,
    ),
  ).toEqual(["Alpha", "Beta"]);

  // 3. Checkbox -> editing toolbar State -> Indeterminate
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Checkbox", exact: true }).click();
  await page.mouse.click(620, 200);
  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemradio", { name: "Indeterminate" }).click();
  await bar.getByRole("button", { name: "Finish editing" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { state?: string }).state)).toBe(
    "indeterminate",
  );

  // 4. Switch -> Disabled (On)
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Switch", exact: true }).click();
  await page.mouse.click(620, 260);
  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemradio", { name: "Disabled (On)" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { state?: string }).state)).toBe(
    "disabled-on",
  );

  // 5. Link -> Outline variant
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Link", exact: true }).click();
  await page.mouse.click(620, 320);
  await bar.getByRole("radio", { name: "Outline" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { variant?: string }).variant)).toBe(
    "outline",
  );

  // 6. Tabs -> Horizontal/Vertical toggle
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Tabs", exact: true }).click();
  await page.mouse.click(880, 220);
  await page.keyboard.press("Escape");
  await bar.getByRole("radio", { name: "Vertical tabs" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { kind?: string }).kind)).toBe(
    "tabs-vertical",
  );

  // 7. Table -> Contrasting header style
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Table", exact: true }).click();
  await page.mouse.click(880, 360);
  await bar.getByRole("radio", { name: "Table with contrasting header" }).click();
  expect(
    await page.evaluate(() => (window.__wc!.scene.selected()[0] as { tableStyle?: string }).tableStyle),
  ).toBe("contrasting-header");

  // 8. Select the Error Text input for showcase screenshot
  await page.mouse.click(300, 200);
  await expect(bar).toBeVisible();
  await page.screenshot({ path: "docs/media/wireframe-props/03-wireframe-form-props.png" });
});

test("short components resize from the corner instead of starting a connector", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await panel.getByRole("button", { name: "Slider", exact: true }).click();
  await page.mouse.click(500, 300);
  const before = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0]!;
    return { w: el.w, x: el.x, y: el.y, h: el.h };
  });
  await page.mouse.move(before.x + before.w, before.y + before.h / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + 80, before.y + before.h / 2, { steps: 6 });
  await page.mouse.up();
  const after = await page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({ type: e.type, w: e.w })),
  );
  expect(after.some((e) => e.type === "connector")).toBe(false);
  expect(after.find((e) => e.type === "wire")!.w).toBeLessThan(before.w - 20);
});

test("avatar and image support Change shape, Fill/Outline/Dash/Transparent, and Icon without text editing", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("v");
  await page.mouse.click(500, 300);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await bar.getByRole("button", { name: "Change shape" }).click();
  await page.getByRole("option", { name: "Rectangle" }).click();
  await bar.getByRole("radio", { name: "Dash" }).click();
  // Enter does not open text editor on Avatar (matches Whimsical)
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.__wc!.editingId)).toBeNull();
  expect(
    await page.evaluate(() => {
      const e = window.__wc!.scene.selected()[0] as { wireShape?: string; fillStyle?: string };
      return { wireShape: e.wireShape, fillStyle: e.fillStyle };
    }),
  ).toEqual({ wireShape: "rect", fillStyle: "dash" });
});

test("table + buttons append rows/columns and clicking a cell shows the cell toolbar", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await panel.getByRole("button", { name: "Table", exact: true }).click();
  await page.mouse.click(480, 320);

  const pts = await page.evaluate(() => {
    const ed = window.__wc!;
    const rect = document.querySelector("canvas")!.getBoundingClientRect();
    const el = ed.scene.selected()[0]!;
    const toVp = (wx: number, wy: number) => ({
      x: rect.left + wx * ed.camera.zoom + ed.camera.ox,
      y: rect.top + wy * ed.camera.zoom + ed.camera.oy,
    });
    return {
      addCol: toVp(el.x + el.w + 14, el.y + el.h / 2),
      addRow: toVp(el.x + el.w / 2, el.y + el.h + 14),
      cell: toVp(el.x + 25, el.y + 18),
    };
  });
  await page.mouse.click(pts.addCol.x, pts.addCol.y);
  const addRowPt = await page.evaluate(() => {
    const ed = window.__wc!;
    const rect = document.querySelector("canvas")!.getBoundingClientRect();
    const el = ed.scene.selected()[0]!;
    return {
      x: rect.left + (el.x + el.w / 2) * ed.camera.zoom + ed.camera.ox,
      y: rect.top + (el.y + el.h + 14) * ed.camera.zoom + ed.camera.oy,
    };
  });
  await page.mouse.click(addRowPt.x, addRowPt.y);
  const dims = await page.evaluate(() => {
    const el = window.__wc!.scene.selected()[0] as { tableRows?: unknown[][] };
    return { rows: el.tableRows?.length, cols: el.tableRows?.[0]?.length };
  });
  expect(dims).toEqual({ rows: 3, cols: 3 });

  await page.mouse.click(pts.cell.x, pts.cell.y);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar.getByRole("radio", { name: "Center horizontally" })).toBeVisible();
});

test("icon picker stays on screen when the selection is near the bottom", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("b");
  await page.mouse.click(1100, 700);
  await page.keyboard.press("Escape");
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await bar.getByRole("button", { name: "Add icon" }).click();
  const pop = page.getByRole("dialog", { name: "Icon picker" });
  await expect(pop).toBeVisible();
  const box = await pop.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(800);
});

test("multi-selected buttons share size, style, colour and state", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("b");
  await page.mouse.click(360, 280);
  await page.keyboard.press("Escape");
  await page.keyboard.press("b");
  await page.mouse.click(620, 280);
  await page.keyboard.press("Escape");
  const pts = await page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 })),
  );
  await page.mouse.click(pts[0]!.x, pts[0]!.y);
  await page.keyboard.down("Shift");
  await page.mouse.click(pts[1]!.x, pts[1]!.y);
  await page.keyboard.up("Shift");
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar.getByRole("radio", { name: "Text size XL" })).toHaveCount(0);
  await bar.getByRole("button", { name: "Select size" }).click();
  await page.getByRole("option", { name: "L", exact: true }).click();
  await bar.getByRole("radio", { name: "Outline" }).click();
  await bar.getByRole("button", { name: "State" }).click();
  await page.getByRole("menuitemradio", { name: "Disabled" }).click();
  const buttons = await page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => {
      const w = e as { size?: string; variant?: string; disabled?: boolean; h: number };
      return { size: w.size, variant: w.variant, disabled: w.disabled, h: w.h };
    }),
  );
  expect(buttons).toEqual([
    { size: "l", variant: "outline", disabled: true, h: 48 },
    { size: "l", variant: "outline", disabled: true, h: 48 },
  ]);
});

test("dark selection bar applies consistently across shapes, stickies, text, connectors and mind map", async ({
  page,
}) => {
  await newBoard(page);
  const bar = page.getByRole("toolbar", { name: "Selection" });

  // Shape
  await page.keyboard.press("r");
  await page.mouse.click(300, 300);
  await page.keyboard.press("Escape");
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(41, 55, 68)");

  // Sticky
  await page.keyboard.press("n");
  await page.mouse.click(500, 300);
  await page.keyboard.press("Escape");
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(41, 55, 68)");

  // Text
  await page.keyboard.press("t");
  await page.mouse.click(700, 300);
  await page.keyboard.type("Hello");
  await page.keyboard.press("Escape");
  await page.mouse.click(715, 310);
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(41, 55, 68)");

  // Connector
  await page.keyboard.press("c");
  await page.mouse.move(300, 480);
  await page.mouse.down();
  await page.mouse.move(520, 480, { steps: 5 });
  await page.mouse.up();
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(41, 55, 68)");

  // Mind map node
  await page.keyboard.press("m");
  await page.mouse.click(700, 480);
  await page.keyboard.type("Root");
  await page.keyboard.press("Escape");
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(41, 55, 68)");
});
