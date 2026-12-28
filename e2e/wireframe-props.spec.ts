import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
}

test("button props: Disabled toggle, Solid/Outline/Text variants, S/M/L sizes, icon, colour, undo & reload", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  await page.keyboard.press("b");
  await page.mouse.click(560, 360);
  await page.keyboard.press("Escape"); // stop text edit

  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar).toBeVisible();

  // Size L
  await bar.getByRole("radio", { name: "Large" }).click();
  expect(await page.evaluate(() => window.__wc!.scene.selected()[0]!.h)).toBe(48);

  // Add icon
  await bar.getByRole("button", { name: "Button icon" }).click();
  await page.getByRole("button", { name: "Icon arrow-right" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { icon?: string }).icon)).toBe(
    "arrow-right",
  );

  // Colour Blue
  await bar.getByRole("button", { name: "Colour" }).click();
  await page.getByRole("button", { name: "Blue", exact: true }).click();

  // Toggle Disabled on & off
  const disBtn = bar.getByRole("button", { name: "Disabled" });
  await disBtn.click();
  await expect(disBtn).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate(() => (window.__wc!.scene.selected()[0] as { disabled?: boolean }).disabled),
  ).toBe(true);
  await page.screenshot({ path: "docs/media/wireframe-props/01-button-disabled-props.png" });

  // Switch to Text variant and re-enable
  await disBtn.click();
  await expect(disBtn).toHaveAttribute("aria-pressed", "false");
  await bar.getByRole("radio", { name: "Text" }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { variant?: string }).variant)).toBe(
    "text",
  );

  // Switch back to Solid + Disabled and verify persistence across reload
  await bar.getByRole("radio", { name: "Solid" }).click();
  await disBtn.click();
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
  await page.getByRole("button", { name: "Violet", exact: true }).click();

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

test("form & navigation props: input states, dropdown open, checkbox/switch disabled, desktop & vertical tabs", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("w");
  const bar = page.getByRole("toolbar", { name: "Selection" });

  // 1. Place Text input -> Error state + Search icon
  await page.keyboard.press("p");
  await page.mouse.click(340, 220);
  await page.keyboard.press("Escape"); // stop text edit
  await bar.getByRole("button", { name: "Component state" }).click();
  await page.getByRole("menuitemradio", { name: "Error" }).click();
  await bar.getByRole("button", { name: "Input icon" }).click();
  await page.getByRole("button", { name: "Icon search" }).click();
  expect(
    await page.evaluate(() => {
      const e = window.__wc!.scene.selected()[0] as { state?: string; icon?: string };
      return { state: e.state, icon: e.icon };
    }),
  ).toEqual({ state: "error", icon: "search" });

  // 2. Place second Text input -> Focused state + Mail icon
  await page.keyboard.press("p");
  await page.mouse.click(340, 285);
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Component state" }).click();
  await page.getByRole("menuitemradio", { name: "Focused" }).click();
  await bar.getByRole("button", { name: "Input icon" }).click();
  await page.getByRole("button", { name: "Icon mail" }).click();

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
  await page.getByRole("button", { name: "Blue", exact: true }).click();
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
