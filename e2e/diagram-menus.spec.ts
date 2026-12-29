import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.waitForFunction(() => !!window.__wc);
}

test("connector toolbar: markers, working Swap endpoints, line styles, hops, Elbow, and label background", async ({
  page,
}) => {
  await newBoard(page);
  // Create two connected rectangles
  await page.evaluate(() => {
    const e = window.__wc!;
    e.setTool("rect");
  });
  await page.mouse.click(260, 340);
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const e = window.__wc!;
    const a = e.scene.ordered()[0]!;
    e.scene.setSelection([a.id]);
    e.keyDown({ key: "ArrowRight", altKey: true, metaKey: false, ctrlKey: false, shiftKey: false });
  });
  await page.keyboard.press("Escape");

  // Select the connector
  const connId = await page.evaluate(() => {
    const c = window.__wc!.scene.ordered().find((e) => e.type === "connector")!;
    window.__wc!.scene.setSelection([c.id]);
    return c.id;
  });

  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar).toBeVisible();

  // Default: arrowStart = none, arrowEnd = arrow
  let state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ arrowStart: "none", arrowEnd: "arrow", routing: "elbow", jump: true });

  // Open To endpoint popover and pick Diamond (one of the 8 markers)
  await bar.getByRole("button", { name: "To endpoint style" }).click();
  const endGrid = page.getByRole("listbox", { name: "To endpoint arrowheads" });
  await expect(endGrid).toBeVisible();
  await expect(endGrid.getByRole("option")).toHaveCount(8);
  await endGrid.getByRole("option", { name: "Diamond" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ arrowEnd: "diamond" });

  // Open From endpoint popover and pick Zero or many
  await bar.getByRole("button", { name: "From endpoint style" }).click();
  const startGrid = page.getByRole("listbox", { name: "From endpoint arrowheads" });
  await expect(startGrid).toBeVisible();
  await expect(startGrid.getByRole("option")).toHaveCount(8);
  await startGrid.getByRole("option", { name: "Zero or many" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ arrowStart: "zero-or-many", arrowEnd: "diamond" });

  // Click Swap endpoints — markers must actually swap!
  await bar.getByRole("button", { name: "Swap endpoints" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ arrowStart: "diamond", arrowEnd: "zero-or-many" });

  // Undo restores before swap; redo swaps again
  await page.keyboard.press("Meta+z").catch(() => {});
  await page.evaluate(() => window.__wc!.undo());
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ arrowStart: "zero-or-many", arrowEnd: "diamond" });
  await page.evaluate(() => window.__wc!.redo());
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ arrowStart: "diamond", arrowEnd: "zero-or-many" });

  // Line style: Dash -> Fill -> Outline
  await bar.getByRole("radio", { name: "Dash" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state?.style.strokeStyle).toBe("dashed");
  await bar.getByRole("radio", { name: "Fill" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state?.style.strokeWidth).toBe(20);
  await bar.getByRole("radio", { name: "Outline" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state?.style.strokeWidth).toBe(4);

  // Elbow toggle
  await bar.getByRole("button", { name: "Elbow" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ routing: "straight" });
  await bar.getByRole("button", { name: "Elbow" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ routing: "elbow" });

  // Line hops popover: switch to Arc hop
  await bar.getByRole("button", { name: "Line hops style" }).click();
  await page.getByRole("option", { name: "Arc hop" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ jump: true, hopStyle: "arc" });

  // Add text label & toggle Solid background
  await bar.getByRole("button", { name: "Add text" }).click();
  await page.keyboard.type("Test");
  await bar.getByRole("radio", { name: "Solid background" }).click();
  await bar.getByRole("button", { name: "Finish editing" }).click();
  state = await page.evaluate((id) => window.__wc!.scene.get(id), connId);
  expect(state).toMatchObject({ text: "Test", labelBg: "solid" });
});

test("rectangle toolbar: 13 shapes, Fill/Outline/Dash + Transparent, icon variants, and Rotate", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(500, 360);
  await page.keyboard.press("Escape");

  const bar = page.getByRole("toolbar", { name: "Selection" });
  await expect(bar).toBeVisible();

  // Shape picker has 13 shapes including parallelogram
  await bar.getByRole("button", { name: "Change shape" }).click();
  const shapeGrid = page.getByRole("listbox", { name: "Shapes" });
  await expect(shapeGrid.getByRole("option")).toHaveCount(13);
  await shapeGrid.getByRole("option", { name: "parallelogram", exact: true }).click();
  expect(await page.evaluate(() => (window.__wc!.scene.selected()[0] as { shape: string }).shape)).toBe(
    "parallelogram",
  );

  // Switch back to rect, pick Blue, test Dash + Transparent together
  await bar.getByRole("button", { name: "Change shape" }).click();
  await page.getByRole("option", { name: "rect", exact: true }).click();
  await bar.getByRole("button", { name: "Color" }).click();
  await page.getByRole("option", { name: "Blue" }).click();
  await bar.getByRole("radio", { name: "Dash" }).click();
  await bar.getByRole("button", { name: "Transparent" }).click();
  const style = await page.evaluate(() => window.__wc!.scene.selected()[0]!.style);
  expect(style.strokeStyle).toBe("dashed");
  expect(style.fill).toBe("transparent");

  // Icon picker with Multicolor / Fill / Outline toggles
  await bar.getByRole("button", { name: "Add icon" }).click();
  const picker = page.getByRole("dialog", { name: "Icon picker" });
  await expect(picker).toBeVisible();
  await picker.getByRole("radio", { name: "Multicolor" }).click();
  await picker.getByRole("textbox", { name: "Search icons" }).fill("heart");
  await picker.getByRole("option", { name: "heart", exact: true }).click();
  const withIcon = await page.evaluate(
    () =>
      window.__wc!.scene.selected()[0] as unknown as {
        icon: string;
        iconVariant: string;
        w: number;
        h: number;
      },
  );
  expect(withIcon.icon).toBe("heart");
  expect(withIcon.iconVariant).toBe("colour");
  await page.keyboard.press("Escape");

  // Rotate swaps w and h and sets rotation = 90
  await bar.getByRole("button", { name: "Rotate" }).click();
  const rotated = await page.evaluate(
    () => window.__wc!.scene.selected()[0] as unknown as { rotation: number; w: number; h: number },
  );
  expect(rotated.rotation).toBe(90);
  expect(rotated.w).toBe(withIcon.h);
  expect(rotated.h).toBe(withIcon.w);
});

test("hover tooltips appear on selection-bar controls with key caps, hide on popover, and do not show in More menu", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(500, 360);
  await page.keyboard.press("Escape");

  const bar = page.getByRole("toolbar", { name: "Selection" });
  const tip = page.getByRole("tooltip");

  // Hover Add text -> shows "Add text" + "Enter" key cap after delay
  await bar.getByRole("button", { name: "Add text" }).hover();
  await expect(tip).toBeVisible({ timeout: 2000 });
  await expect(tip).toContainText("Add text");
  await expect(tip).toContainText("Enter");

  // Moving to neighbouring Rotate shows immediately (warm hover)
  await bar.getByRole("button", { name: "Rotate" }).hover();
  await expect(tip).toContainText("Rotate");
  const tipBox = (await tip.boundingBox())!;
  const barBox = (await bar.boundingBox())!;
  expect(Math.abs(barBox.y - (tipBox.y + tipBox.height) - 9)).toBeLessThanOrEqual(1);

  // Opening More menu hides bar tooltip, and hovering a More menu row does NOT show a tooltip
  await bar.getByRole("button", { name: "More", exact: true }).click();
  await expect(tip).toBeHidden();
  const copyRow = page.getByRole("menuitem", { name: /^Copy/ }).first();
  await copyRow.hover();
  await page.waitForTimeout(600);
  await expect(tip).toBeHidden();
});

test("selection bar icons are consistent, centred, and share the left toolbar text icon", async ({
  page,
}) => {
  await newBoard(page);
  await page.keyboard.press("r");
  await page.mouse.click(500, 360);
  await page.keyboard.press("Escape");

  const bar = page.getByRole("toolbar", { name: "Selection" });
  const paths = (locator: ReturnType<Page["locator"]>) =>
    locator.locator("path").evaluateAll((els) => els.map((el) => el.getAttribute("d")));

  const leftText = page.getByRole("button", { name: "Text", exact: true }).locator("svg");
  const barText = bar.getByRole("button", { name: "Add text" }).locator("svg");
  await expect(barText).toBeVisible();
  expect(await paths(barText)).toEqual(await paths(leftText));

  const shapeIcon = bar.getByRole("button", { name: "Change shape" }).locator("svg");
  const addIcon = bar.getByRole("button", { name: "Add icon" }).locator("svg");
  expect(await shapeIcon.innerHTML()).not.toEqual(await addIcon.innerHTML());

  for (const name of ["Add text", "Change shape", "Color", "Add icon", "Rotate", "Duplicate", "More"]) {
    const button = bar.getByRole("button", { name, exact: true });
    const geometry = await button.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const content = el.querySelector("svg:not(.btn-corner), .swatch")!;
      const c = content.getBoundingClientRect();
      const corner = el.querySelector(".btn-corner")?.getBoundingClientRect();
      return {
        w: b.width,
        h: b.height,
        dx: c.x + c.width / 2 - (b.x + b.width / 2),
        dy: c.y + c.height / 2 - (b.y + b.height / 2),
        corner: corner
          ? {
              right: b.right - corner.right,
              bottom: b.bottom - corner.bottom,
            }
          : null,
      };
    });
    expect(geometry.w, name).toBe(32);
    expect(geometry.h, name).toBe(28);
    expect(Math.abs(geometry.dx), name).toBeLessThanOrEqual(0.5);
    expect(Math.abs(geometry.dy), name).toBeLessThanOrEqual(0.5);
    if (["Change shape", "Color", "Add icon"].includes(name)) {
      expect(geometry.corner, name).toEqual({ right: 2, bottom: 1 });
    }
  }

  for (const name of ["Add text", "Change shape", "Add icon", "Rotate", "Duplicate"]) {
    const svg = bar.getByRole("button", { name, exact: true }).locator("svg");
    const width = await svg.evaluate((el) =>
      parseFloat(getComputedStyle(el.querySelector("path, rect")!).strokeWidth),
    );
    expect(width, name).toBeCloseTo(1.25, 1);
  }
  const colorStyle = await bar
    .getByRole("button", { name: "Color", exact: true })
    .locator(".swatch")
    .evaluate((el) => ({
      border: getComputedStyle(el).borderTopWidth,
      shadow: getComputedStyle(el).boxShadow,
    }));
  expect(colorStyle).toEqual({ border: "0px", shadow: "none" });

  const dash = bar.getByRole("radio", { name: "Dash", exact: true }).locator("rect");
  await expect(dash).toHaveAttribute("fill", "currentColor");
  await expect(addIcon.locator("path").last()).toHaveAttribute("fill", "none");

  expect((await bar.boundingBox())!.height).toBe(40);
  const separations = await bar
    .locator(".csep")
    .evaluateAll((els) =>
      els.map((el) => ({ w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height })),
    );
  expect(separations.length).toBeGreaterThan(0);
  for (const sep of separations) expect(sep).toEqual({ w: 1, h: 20 });
});
