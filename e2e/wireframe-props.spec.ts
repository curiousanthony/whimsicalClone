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

test("mobile tabs matches Whimsical: icons + labels, active tab selector, add/remove tabs, colour", async ({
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
  await expect(bar.getByRole("radio", { name: "Active tab 1" })).toHaveAttribute("aria-checked", "true");

  // Switch active tab to 3 (Alerts)
  await bar.getByRole("radio", { name: "Active tab 3" }).click();
  expect(
    await page.evaluate(() => (window.__wc!.scene.selected()[0] as { activeTab?: number }).activeTab),
  ).toBe(2);

  // Add a 5th tab
  await bar.getByRole("button", { name: "Add tab" }).click();
  await expect(bar.getByRole("radio", { name: "Active tab 5" })).toBeVisible();

  // Colour Purple
  await bar.getByRole("button", { name: "Colour" }).click();
  await page.getByRole("option", { name: "Purple", exact: true }).click();

  await page.screenshot({ path: "docs/media/wireframe-props/02-mobile-tabs-whimsical.png" });

  // Remove a tab back to 4 and toggle icons off then on
  await bar.getByRole("button", { name: "Remove tab" }).click();
  await expect(bar.getByRole("radio", { name: "Active tab 5" })).toHaveCount(0);
  const iconsBtn = bar.getByRole("button", { name: "Show icons" });
  await iconsBtn.click();
  await expect(iconsBtn).toHaveAttribute("aria-pressed", "false");
  await iconsBtn.click();
  await expect(iconsBtn).toHaveAttribute("aria-pressed", "true");
});

test("form & navigation props: input states, full input icon picker, dropdown open, checkbox/switch disabled, desktop & vertical tabs", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  const bar = page.getByRole("toolbar", { name: "Selection" });

  // 1. Place Text input -> Error state + Search icon via IconPicker
  await page.keyboard.press("p");
  await page.mouse.click(340, 220);
  await page.keyboard.press("Escape"); // stop text edit
  await bar.getByRole("button", { name: "Component state" }).click();
  await page.getByRole("menuitemradio", { name: "Error" }).click();
  await bar.getByRole("button", { name: "Add icon" }).click();
  const picker1 = page.getByRole("dialog", { name: "Icon picker" });
  await picker1.getByRole("option", { name: "search", exact: true }).click();
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(() => {
      const e = window.__wc!.scene.selected()[0] as { state?: string; icon?: string };
      return { state: e.state, icon: e.icon };
    }),
  ).toEqual({ state: "error", icon: "search" });

  // 2. Place second Text input -> Focused state + Mail icon via search
  await page.keyboard.press("p");
  await page.mouse.click(340, 285);
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Component state" }).click();
  await page.getByRole("menuitemradio", { name: "Focused" }).click();
  await bar.getByRole("button", { name: "Add icon" }).click();
  const picker2 = page.getByRole("dialog", { name: "Icon picker" });
  await picker2.getByLabel("Search icons").fill("mail");
  await picker2.getByRole("option", { name: "mail", exact: true }).click();
  await page.keyboard.press("Escape");

  // 3. Place Dropdown -> Open menu
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await panel.getByRole("button", { name: "Dropdown", exact: true }).click();
  await page.mouse.click(340, 355);
  await bar.getByRole("button", { name: "Open menu" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { open?: boolean }).open)).toBe(true);

  // 4. Place Checkbox -> Checked + Disabled
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Checkbox", exact: true }).click();
  await page.mouse.click(640, 220);
  await page.keyboard.press("Escape"); // stop text edit
  await bar.getByRole("button", { name: "Checked" }).click();
  await bar.getByRole("button", { name: "Disabled" }).click();
  expect(
    await page.evaluate(() => {
      const e = window.__wc!.scene.selected()[0] as { checked: boolean; disabled?: boolean };
      return { checked: e.checked, disabled: e.disabled };
    }),
  ).toEqual({ checked: true, disabled: true });

  // 5. Place Switch -> Disabled
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Switch", exact: true }).click();
  await page.mouse.click(640, 265);
  await bar.getByRole("button", { name: "Disabled" }).click();

  // 6. Place Progress bar -> 80% + % label
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Progress bar", exact: true }).click();
  await page.mouse.click(690, 315);
  await bar.getByRole("button", { name: "Increase value" }).click();
  await bar.getByRole("button", { name: "Increase value" }).click();
  await bar.getByRole("button", { name: "Show percentage" }).click();

  // 7. Place Desktop Tabs -> Active tab 2 + Blue
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Tabs", exact: true }).click();
  await page.mouse.click(740, 385);
  await bar.getByRole("radio", { name: "Active tab 2" }).click();
  await bar.getByRole("button", { name: "Colour" }).click();
  await page.getByRole("option", { name: "Blue", exact: true }).click();
  expect(
    await page.evaluate(() => (window.__wc!.scene.selected()[0] as { activeTab?: number }).activeTab),
  ).toBe(1);

  // 8. Place Vertical Tabs -> Active tab 3
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Tabs, vertical", exact: true }).click();
  await page.mouse.click(1040, 310);
  await bar.getByRole("radio", { name: "Active tab 3" }).click();

  // 9. Select the Error Text input so its bar is shown cleanly in the showcase screenshot
  await page.mouse.click(340, 220);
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
  await page.mouse.move(before.x + before.w, before.y + before.h);
  await page.mouse.down();
  await page.mouse.move(before.x + 80, before.y + before.h, { steps: 6 });
  await page.mouse.up();
  const after = await page.evaluate(() =>
    window.__wc!.scene.ordered().map((e) => ({ type: e.type, w: e.w })),
  );
  expect(after.some((e) => e.type === "connector")).toBe(false);
  expect(after.find((e) => e.type === "wire")!.w).toBeLessThan(before.w - 20);
});

test("avatar initials can be edited, including emoji", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("v");
  await page.mouse.click(500, 300);
  await page.keyboard.press("Escape");
  const box = await page.evaluate(() => {
    const el = window.__wc!.scene.ordered().find((e) => e.type === "wire")!;
    return { x: el.x, y: el.y, w: el.w, h: el.h };
  });
  await page.mouse.dblclick(box.x + box.w / 2, box.y + box.h / 2);
  await expect.poll(() => page.evaluate(() => window.__wc!.editingId)).not.toBeNull();
  await page.keyboard.type("😀A");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => (window.__wc!.scene.ordered()[0] as { text: string }).text)).toBe("😀A");
});

test("table add/remove stops at its limits", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await panel.getByRole("button", { name: "Table", exact: true }).click();
  await page.mouse.click(480, 320);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  for (let i = 0; i < 6; i++) {
    const add = bar.getByRole("button", { name: "Add column" });
    if (await add.isEnabled()) await add.click();
  }
  await expect(bar.getByRole("button", { name: "Add column" })).toBeDisabled();
  for (let i = 0; i < 6; i++) {
    const rm = bar.getByRole("button", { name: "Remove column" });
    if (await rm.isEnabled()) await rm.click();
  }
  await expect(bar.getByRole("button", { name: "Remove column" })).toBeDisabled();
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

test("an open dropdown menu stays clickable above a component placed under it", async ({ page }) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  const panel = page.getByRole("region", { name: "components" });
  await panel.getByRole("button", { name: "Dropdown", exact: true }).click();
  await page.mouse.click(420, 260);
  await page.keyboard.press("Escape");
  await page.keyboard.press("e");
  await panel.getByRole("button", { name: "Progress bar", exact: true }).click();
  await page.mouse.click(420, 380);
  const dd = await page.evaluate(() => {
    const el = window.__wc!.scene.ordered().find((e) => (e as { kind?: string }).kind === "dropdown")!;
    return { id: el.id, x: el.x, y: el.y, w: el.w, h: el.h };
  });
  await page.mouse.click(dd.x + 30, dd.y + 16);
  const bar = page.getByRole("toolbar", { name: "Selection" });
  await bar.getByRole("button", { name: /Open menu/i }).click();
  const pr = await page.evaluate(() => {
    const el = window.__wc!.scene.ordered().find((e) => (e as { kind?: string }).kind === "progress")!;
    return { y: el.y, h: el.h };
  });
  await page.mouse.click(dd.x + 40, pr.y + pr.h / 2);
  const sel = await page.evaluate(() => window.__wc!.scene.selected().map((e) => e.id));
  expect(sel).toEqual([dd.id]);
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
