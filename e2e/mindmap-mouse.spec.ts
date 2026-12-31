import { expect, test, type Page } from "@playwright/test";

async function newBoard(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
}

const mindNodes = (page: Page) =>
  page.evaluate(() =>
    window
      .__wc!.scene.ordered()
      .filter((e) => e.type === "mindnode")
      .map((e) => {
        if (e.type !== "mindnode") throw new Error("unreachable");
        return {
          id: e.id,
          text: e.text,
          parentId: e.parentId,
          rootId: e.rootId,
          side: e.side ?? "right",
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          colour: e.colour,
          index: e.index,
        };
      }),
  );

const nodeDot = (page: Page, text: string, kind: "child" | "child-left" | "sibling") =>
  page.evaluate(
    async ({ text, kind }) => {
      const e = window.__wc!;
      const n = e.scene.ordered().find((el) => el.type === "mindnode" && el.text === text);
      if (!n || n.type !== "mindnode") throw new Error("Node not found: " + text);
      e.scene.setSelection([n.id]);
      const kids = e.scene.ordered().filter((el) => el.type === "mindnode" && el.parentId === n.id);
      const c = e.camera;
      const rx = n.x * c.zoom + c.ox;
      const ry = n.y * c.zoom + c.oy;
      const rw = n.w * c.zoom;
      const rh = n.h * c.zoom;
      if (kind === "sibling") return { x: rx + rw / 2, y: ry + rh + 15 };
      if (kind === "child-left") return { x: rx - 14, y: ry + rh / 2 };
      const isLeft = n.side === "left" && !!n.parentId;
      if (kids.length > 0 || n.collapsed) {
        const r = n.collapsed ? 8 : 5.5;
        const tx = (isLeft ? n.x - 10 - r : n.x + n.w + 10 + r) * c.zoom + c.ox;
        const offset = r * c.zoom + 18;
        return { x: isLeft ? tx - offset : tx + offset, y: ry + rh / 2 };
      }
      return { x: isLeft ? rx - 14 : rx + rw + 14, y: ry + rh / 2 };
    },
    { text, kind },
  );

const nodeCenter = (page: Page, text: string) =>
  page.evaluate((t) => {
    const e = window.__wc!;
    const n = e.scene.ordered().find((el) => el.type === "mindnode" && el.text === t);
    if (!n) throw new Error("Node not found: " + t);
    const c = e.camera;
    return { x: (n.x + n.w / 2) * c.zoom + c.ox, y: (n.y + n.h / 2) * c.zoom + c.oy };
  }, text);

test("build mind map with mouse indicators, reorder, reparent, detach, and undo", async ({ page }) => {
  await newBoard(page);

  // Place root node
  await page.keyboard.press("m");
  await page.mouse.click(520, 380);
  await page.keyboard.type("Central");
  await page.keyboard.press("Escape");

  // 1. Click right indicator on Central -> Branch A
  const rootRight = await nodeDot(page, "Central", "child");
  await page.mouse.move(rootRight.x, rootRight.y);
  await expect.poll(() => page.evaluate(() => window.__wc!.hoverMindAdd?.kind ?? null)).toBe("child");
  await page.mouse.click(rootRight.x, rootRight.y);
  await page.keyboard.type("Branch A");
  await page.keyboard.press("Escape");

  // 2. Click bottom indicator on Branch A -> Branch B
  const aBottom = await nodeDot(page, "Branch A", "sibling");
  await page.mouse.move(aBottom.x, aBottom.y);
  await expect.poll(() => page.evaluate(() => window.__wc!.hoverMindAdd?.kind ?? null)).toBe("sibling");
  await page.mouse.click(aBottom.x, aBottom.y);
  await page.keyboard.type("Branch B");
  await page.keyboard.press("Escape");

  // 3. Click right indicator on Branch B -> Leaf B1
  const bRight = await nodeDot(page, "Branch B", "child");
  await page.mouse.click(bRight.x, bRight.y);
  await page.keyboard.type("Leaf B1");
  await page.keyboard.press("Escape");

  // 4. Click bottom indicator on Branch B -> Branch C
  const bBottom = await nodeDot(page, "Branch B", "sibling");
  await page.mouse.click(bBottom.x, bBottom.y);
  await page.keyboard.type("Branch C");
  await page.keyboard.press("Escape");

  // 5. Click left indicator on Central -> Left One
  const rootLeft = await nodeDot(page, "Central", "child-left");
  await page.mouse.click(rootLeft.x, rootLeft.y);
  await page.keyboard.type("Left One");
  await page.keyboard.press("Escape");

  const built = await mindNodes(page);
  expect(built.map((n) => n.text).sort()).toEqual([
    "Branch A",
    "Branch B",
    "Branch C",
    "Central",
    "Leaf B1",
    "Left One",
  ]);
  expect(built.find((n) => n.text === "Left One")!.side).toBe("left");

  // 6. Drag Branch B (with Leaf B1) above Branch A to reorder
  const bCenter = await nodeCenter(page, "Branch B");
  const aCenter = await nodeCenter(page, "Branch A");
  await page.mouse.move(bCenter.x, bCenter.y);
  await page.mouse.down();
  await page.mouse.move(aCenter.x, aCenter.y - 26, { steps: 10 });
  const preview = await page.evaluate(() => window.__wc!.mindDropTarget);
  expect(preview).not.toBeNull();
  expect(preview!.insertAt).toBe(0);
  await page.mouse.up();

  const afterReorder = await mindNodes(page);
  const centralId = afterReorder.find((n) => n.text === "Central")!.id;
  const rightOrder = afterReorder
    .filter((n) => n.parentId === centralId && n.side === "right")
    .sort((a, b) => a.index - b.index)
    .map((n) => n.text);
  expect(rightOrder).toEqual(["Branch B", "Branch A", "Branch C"]);

  // 7. Drag Branch B (with Leaf B1) far below to detach into its own standalone mind map
  const bMoved = await nodeCenter(page, "Branch B");
  await page.mouse.move(bMoved.x, bMoved.y);
  await page.mouse.down();
  await page.mouse.move(bMoved.x + 80, bMoved.y + 320, { steps: 12 });
  const detachPreview = await page.evaluate(() => window.__wc!.mindDropTarget);
  expect(detachPreview).toBeNull();
  await page.mouse.up();

  const afterDetach = await mindNodes(page);
  const detachedB = afterDetach.find((n) => n.text === "Branch B")!;
  const detachedLeaf = afterDetach.find((n) => n.text === "Leaf B1")!;
  expect(detachedB.parentId).toBeNull();
  expect(detachedB.rootId).toBe(detachedB.id);
  expect(detachedLeaf.rootId).toBe(detachedB.id);

  // 8. Undo restores Branch B + Leaf B1 back to Central in one step
  await page.keyboard.press("Control+z");
  const afterUndo = await mindNodes(page);
  expect(afterUndo.find((n) => n.text === "Branch B")!.parentId).toBe(centralId);
  expect(afterUndo.find((n) => n.text === "Leaf B1")!.rootId).toBe(centralId);
});

test("Whimsical mind map toolbar appears just above root and branch with working controls", async ({
  page,
}) => {
  await newBoard(page);

  // Create root + 2 branches via real mind map tool + keyboard
  await page.keyboard.press("m");
  await page.mouse.click(500, 360);
  await page.keyboard.type("Central");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Branch A");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Branch B");
  await page.keyboard.press("Escape");

  // Select Root -> verify Root toolbar is positioned just above Root (NOT 250px below!)
  await page.evaluate(() => {
    const ed = window.__wc!;
    const root = ed.scene.ordered().find((e) => e.type === "mindnode" && !e.parentId)!;
    ed.scene.setSelection([root.id]);
  });

  const bar = page.locator(".contextbar");
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("button", { name: "Bold" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Italic" })).toBeVisible();
  await expect(bar.getByRole("radio", { name: "Horizontal layout" })).toBeVisible();
  await expect(bar.getByRole("radio", { name: "Vertical layout" })).toBeVisible();
  await expect(bar.getByRole("radio", { name: "Curvy connectors" })).toBeVisible();
  await expect(bar.getByRole("radio", { name: "Angular connectors" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "More" })).toBeVisible();
  // Generic selection bar buttons (Group / Close) must NOT appear on mind map toolbar
  await expect(bar.getByRole("button", { name: "Group" })).toHaveCount(0);

  // Verify toolbar sits just above the root node (gap ~16px, well under 40px)
  const rootGap = await page.evaluate(() => {
    const ed = window.__wc!;
    const root = ed.scene.ordered().find((e) => e.type === "mindnode" && !e.parentId)!;
    const barRect = document.querySelector(".contextbar")!.getBoundingClientRect();
    const canvasRect = document.querySelector("canvas")!.getBoundingClientRect();
    const rootTopScreen = canvasRect.top + root.y * ed.camera.zoom + ed.camera.oy;
    return rootTopScreen - barRect.bottom;
  });
  expect(rootGap).toBeGreaterThan(4);
  expect(rootGap).toBeLessThan(40);

  // Toggle Vertical layout & Angular connectors from toolbar
  await bar.getByRole("radio", { name: "Vertical layout" }).click();
  await bar.getByRole("radio", { name: "Angular connectors" }).click();
  const rootProps = await page.evaluate(() => {
    const root = window.__wc!.scene.ordered().find((e) => e.type === "mindnode" && !e.parentId)!;
    return root.type === "mindnode" ? { layout: root.layout, shape: root.connectorShape } : null;
  });
  expect(rootProps).toEqual({ layout: "vertical", shape: "angular" });

  // Switch back to Horizontal + Curvy and select Branch A -> verify Branch toolbar
  await bar.getByRole("radio", { name: "Horizontal layout" }).click();
  await bar.getByRole("radio", { name: "Curvy connectors" }).click();
  await page.evaluate(() => {
    const ed = window.__wc!;
    const branch = ed.scene.ordered().find((e) => e.type === "mindnode" && e.text === "Branch A")!;
    ed.scene.setSelection([branch.id]);
  });

  await expect(bar.getByRole("radio", { name: "Solid branch" })).toBeVisible();
  await expect(bar.getByRole("radio", { name: "Dashed branch" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Branch colour" })).toBeVisible();

  await bar.getByRole("button", { name: "Bold" }).click();
  await bar.getByRole("radio", { name: "Dashed branch" }).click();
  const branchProps = await page.evaluate(() => {
    const b = window.__wc!.scene.ordered().find((e) => e.type === "mindnode" && e.text === "Branch A")!;
    return b.type === "mindnode" ? { bold: b.font.bold, lineStyle: b.lineStyle } : null;
  });
  expect(branchProps).toEqual({ bold: true, lineStyle: "dashed" });
});
