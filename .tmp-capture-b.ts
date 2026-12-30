import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const outDir = "/workspace/whimsical-build/wt-sizing-button-dropdown/docs/media/sizing-button-dropdown";
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: outDir, size: { width: 1280, height: 800 } },
});
const page = await context.newPage();

async function worldToPage(wx: number, wy: number) {
  return page.evaluate(
    ({ x, y }) => {
      const c = window.__wc!.camera;
      const rect = document.querySelector("canvas")!.getBoundingClientRect();
      return { x: rect.left + x * c.zoom + c.ox, y: rect.top + y * c.zoom + c.oy };
    },
    { x: wx, y: wy },
  );
}

await page.goto("http://127.0.0.1:4183/");
await page.waitForFunction(() => !!window.__wclib);
await page.getByRole("button", { name: "New board" }).click();
await page.waitForFunction(() => !!window.__wc);
await page.evaluate(() => window.__wc!.setCamera({ zoom: 1, ox: 0, oy: 0 }));
await page.keyboard.press("w");
await page.waitForTimeout(200);

// Place a Window frame
await page.keyboard.press("f");
await page.keyboard.press("2");
const fPt = await worldToPage(640, 460);
await page.mouse.click(fPt.x, fPt.y);
await page.keyboard.press("Escape");

// 1. Place Text input and try shrinking it -> clamps at 152x40 with horizontal-only handles
await page.keyboard.press("p");
const inpPt = await worldToPage(320, 200);
await page.mouse.click(inpPt.x, inpPt.y);
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
await page.screenshot({ path: outDir + "/01-input-horizontal-handles.png" });

// Drag east handle far left to prove clamping at 152x40
const inpBox = await page.evaluate(() => {
  const e = window.__wc!.scene.ordered().find((x) => x.type === "wire" && x.kind === "input")!;
  return { x: e.x, y: e.y, w: e.w, h: e.h };
});
const eHandle = await worldToPage(inpBox.x + inpBox.w, inpBox.y + inpBox.h / 2);
const eSqueeze = await worldToPage(inpBox.x + 20, inpBox.y + inpBox.h / 2);
await page.mouse.move(eHandle.x, eHandle.y);
await page.mouse.down();
await page.mouse.move(eSqueeze.x, eSqueeze.y, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(200);

// 2. Place Dropdown, add Apple / Banana / Cherry, deselect -> options remain visible!
await page.evaluate(() => window.__wc!.setTool("wire:dropdown"));
const ddPt = await worldToPage(320, 320);
await page.mouse.click(ddPt.x, ddPt.y);
await page.keyboard.press("Enter");
await page.waitForTimeout(150);
const ddEditor = page.getByTestId("dropdown-editor");
await ddEditor.locator("input").first().fill("Apple");
await page.getByTestId("dropdown-add-option").click();
await ddEditor.locator("input").nth(1).fill("Banana");
await page.getByTestId("dropdown-add-option").click();
await ddEditor.locator("input").nth(2).fill("Cherry");
const emptyPt = await worldToPage(950, 600);
await page.mouse.click(emptyPt.x, emptyPt.y);
await page.waitForTimeout(250);
await page.screenshot({ path: outDir + "/02-dropdown-deselected-options.png" });

// 3. Place 3 Buttons: Fill (40px), Outline (40px transparent), Link (24px no underline)
await page.keyboard.press("b");
const b1Pt = await worldToPage(600, 200);
await page.mouse.click(b1Pt.x, b1Pt.y);
await page.keyboard.press("Escape");

await page.keyboard.press("b");
const b2Pt = await worldToPage(720, 200);
await page.mouse.click(b2Pt.x, b2Pt.y);
await page.keyboard.press("Escape");
await page.getByRole("radio", { name: "Outline" }).click();
await page.waitForTimeout(200);
await page.screenshot({ path: outDir + "/03-button-outline-M.png" });

await page.keyboard.press("b");
const b3Pt = await worldToPage(840, 200);
await page.mouse.click(b3Pt.x, b3Pt.y);
await page.keyboard.press("Escape");
await page.getByRole("radio", { name: "Link" }).click();
await page.waitForTimeout(200);
await page.screenshot({ path: outDir + "/04-button-link-M.png" });

// 4. Place Switch (no handles) and Avatar (4 corner handles)
await page.evaluate(() => window.__wc!.setTool("wire:switch"));
const swPt = await worldToPage(600, 320);
await page.mouse.click(swPt.x, swPt.y);
await page.waitForTimeout(200);
await page.screenshot({ path: outDir + "/05-switch-fixed-no-handles.png" });

await page.evaluate(() => window.__wc!.setTool("wire:avatar"));
const avPt = await worldToPage(720, 320);
await page.mouse.click(avPt.x, avPt.y);
await page.waitForTimeout(250);
await page.screenshot({ path: outDir + "/06-avatar-2d-handles.png" });

await context.close();
await browser.close();
