import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
}

/** Press a physical key with the character a given layout types (Playwright's press only knows US keys). */
async function pressPhysical(page: Page, code: string, key: string, shiftKey = false) {
  await page.evaluate(
    ([code, key, shift]) => {
      const target = document.activeElement ?? window;
      target.dispatchEvent(
        new KeyboardEvent("keydown", {
          code: code as string,
          key: key as string,
          shiftKey: shift as boolean,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    [code, key, shiftKey] as const,
  );
}

const tool = (page: Page) => page.evaluate(() => window.__wc!.tool);

test("frame picker: W, F then the French AZERTY top row picks frames like 1–7", async ({ page }) => {
  await newBoard(page);
  const azerty: [string, string, string][] = [
    ["Digit1", "&", "frame:plain"],
    ["Digit2", "é", "frame:window"],
    ["Digit3", '"', "frame:iphone"],
    ["Digit4", "'", "frame:android"],
    ["Digit5", "(", "frame:tablet"],
    ["Digit6", "-", "frame:watch"],
    ["Digit7", "è", "frame:iphone-duo"],
  ];
  // start from Diagram mode, then from Wireframe mode: W goes to Wireframe, F opens the frames
  for (const mode of ["q", "w"]) {
    for (const [code, key, expected] of azerty) {
      await page.keyboard.press("Escape");
      await page.keyboard.press(mode);
      await page.keyboard.press("w");
      await page.keyboard.press("f");
      await expect(page.getByRole("region", { name: "frames" })).toBeVisible();
      await pressPhysical(page, code, key);
      expect(await tool(page), `${mode} f ${key}`).toBe(expected);
    }
  }
  // plain digits still work, and "-" in the frames panel is the 6 key (Watch), not zoom out
  await page.keyboard.press("Escape");
  await page.keyboard.press("f");
  await page.keyboard.press("4");
  expect(await tool(page)).toBe("frame:android");
});

test("zoom 1 / 2 / 0 answer the unshifted AZERTY keys too", async ({ page }) => {
  await newBoard(page);
  await page.mouse.click(600, 400);
  await page.keyboard.press("Escape");
  const zoom = () => page.evaluate(() => window.__wc!.camera.zoom);
  await page.keyboard.press("+");
  const zoomed = await zoom();
  expect(zoomed).not.toBe(1);
  await pressPhysical(page, "Digit0", "à");
  expect(await zoom()).toBe(1);
});

test("shapes, components and frames preview and land with their top-left corner at the cursor", async ({
  page,
}) => {
  await newBoard(page);
  await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
  await page.keyboard.press("r");
  await page.mouse.move(420, 300);
  let ghost = await page.evaluate(() => window.__wc!.placementGhost()!);
  expect({ x: ghost.x, y: ghost.y }).toEqual({ x: 420, y: 300 });
  await page.mouse.click(420, 300);

  await page.keyboard.press("Escape");
  await page.keyboard.press("w");
  await page.keyboard.press("b");
  await page.mouse.move(700, 520);
  ghost = await page.evaluate(() => window.__wc!.placementGhost()!);
  expect({ x: ghost.x, y: ghost.y }).toEqual({ x: 700, y: 520 });
  await page.mouse.click(700, 520);
  await page.keyboard.press("Escape");

  await page.keyboard.press("f");
  await pressPhysical(page, "Digit2", "é");
  await page.mouse.move(760, 560);
  ghost = await page.evaluate(() => window.__wc!.placementGhost()!);
  expect(ghost.type).toBe("frame");
  expect({ x: ghost.x, y: ghost.y }).toEqual({ x: 760, y: 560 });
  await page.mouse.click(760, 560);
  const placed = await page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .map((e) => ({ type: e.type, x: e.x, y: e.y }))
      .sort((a, b) => a.x - b.x),
  );
  expect(placed).toEqual([
    { type: "shape", x: 420, y: 300 },
    { type: "wire", x: 700, y: 520 },
    { type: "frame", x: 760, y: 560 },
  ]);
});
