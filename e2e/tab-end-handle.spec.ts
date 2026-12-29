import { expect, test } from "@playwright/test";

for (const kind of ["tabs", "tabs-mobile", "tabs-vertical"] as const) {
  test(kind + ": editing shows a clickable end handle that adds a tab at every zoom", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => !!window.__wclib);
    await page.getByRole("button", { name: "New board" }).click();
    await page.waitForFunction(() => !!window.__wc);
    await page.keyboard.press("w");

    for (const zoom of [0.25, 0.5, 1, 2]) {
      await page.evaluate(
        ({ kind, zoom }) => {
          const e = window.__wc!;
          e.stopEditing();
          e.selectAll();
          e.deleteSelection();
          e.setCamera({ zoom: 1, ox: 0, oy: 0 });
          e.setTool("wire:" + kind);
          const p = {
            x: 400,
            y: 300,
            button: 0,
            shiftKey: false,
            altKey: false,
            metaKey: false,
            ctrlKey: false,
          };
          e.pointerDown(p);
          e.pointerUp(p);
          e.stopEditing();
          const el = e.scene.ordered().at(-1)!;
          e.scene.setSelection([el.id]);
          e.setCamera({ zoom, ox: 400 - el.x * zoom, oy: 320 - el.y * zoom });
        },
        { kind, zoom },
      );

      const geometry = () =>
        page.evaluate(() => {
          const e = window.__wc!;
          const el = e.scene.ordered().at(-1)!;
          const c = e.camera;
          const rect = document.querySelector("canvas")!.getBoundingClientRect();
          return {
            x: rect.left + el.x * c.zoom + c.ox,
            y: rect.top + el.y * c.zoom + c.oy,
            w: el.w * c.zoom,
            h: el.h * c.zoom,
          };
        });

      const endPoint = async (offset = 0) => {
        const g = await geometry();
        return kind === "tabs-vertical"
          ? { x: g.x + g.w / 2, y: g.y + g.h + offset }
          : { x: g.x + g.w + offset, y: g.y + g.h / 2 };
      };
      const labels = () =>
        page.evaluate(() => {
          const el = window.__wc!.scene.ordered().at(-1) as unknown as {
            tabItems?: { label: string }[];
            text: string;
          };
          return el.tabItems?.map((t) => t.label) ?? [el.text];
        });

      const pixel = async (offset: number) => {
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const pt = await endPoint(offset);
        return page.getByTestId("board-canvas").evaluate((canvas: HTMLCanvasElement, pt) => {
          const r = canvas.getBoundingClientRect();
          const dpr = canvas.width / r.width;
          return Array.from(
            canvas
              .getContext("2d")!
              .getImageData(Math.floor((pt.x - r.left) * dpr), Math.floor((pt.y - r.top) * dpr), 1, 1).data,
          );
        }, pt);
      };

      await page.mouse.move(1000, 700);
      // Selecting the whole group does not show the end dot.
      expect((await pixel(2.5))[0]).toBeGreaterThan(150);

      await page
        .getByRole("toolbar", { name: "Selection" })
        .getByRole("button", { name: "Edit tab" })
        .click();
      const editor = page.getByTestId("text-editor");
      await expect(editor).toBeFocused();
      await page.keyboard.type("Home");
      await page.mouse.move(1000, 700);

      const blue = await pixel(2.5);
      expect(blue[2]).toBeGreaterThan(150);
      expect(blue[0]).toBeLessThan(100);

      const hover = await endPoint(2);
      await page.mouse.move(hover.x, hover.y);
      await expect(page.getByTestId("board-canvas").locator("..")).toHaveCSS("cursor", "pointer");
      const expanded = await pixel(9);
      expect(expanded[2]).toBeGreaterThan(150);
      expect(expanded[0]).toBeLessThan(100);

      // At low zoom, click the centre itself: the text field must not block it.
      let end = await endPoint(zoom < 0.5 ? 0 : 12);
      await page.mouse.click(end.x, end.y);
      await expect(editor).toBeFocused();
      await expect(editor).toHaveValue("");
      await expect(editor).toHaveAttribute("placeholder", "Tab");
      await page.keyboard.type("Search");
      await page.keyboard.press("Escape");
      await expect(editor).toHaveCount(0);
      expect(await labels()).toEqual(["Home", "Search"]);

      await page.keyboard.press("ControlOrMeta+z");
      expect(await labels()).toEqual(["Home"]);
      await page.keyboard.press("ControlOrMeta+Shift+z");
      expect(await labels()).toEqual(["Home", "Search"]);

      // Edit the first tab; the handle still appends at the end.
      await page
        .getByRole("toolbar", { name: "Selection" })
        .getByRole("button", { name: "Edit tab" })
        .click();
      end = await endPoint();
      await page.mouse.click(end.x, end.y);
      await page.keyboard.type("Settings");
      await page.keyboard.press("Escape");
      expect(await labels()).toEqual(["Home", "Search", "Settings"]);

      // Dragging the dot adds exactly one tab as soon as the drag starts.
      await page
        .getByRole("toolbar", { name: "Selection" })
        .getByRole("button", { name: "Edit tab" })
        .click();
      const dragFrom = await endPoint();
      const dragTo = await endPoint(150);
      await page.mouse.move(dragFrom.x, dragFrom.y);
      await page.mouse.down();
      await page.mouse.move(
        dragFrom.x + (kind === "tabs-vertical" ? 0 : 20),
        dragFrom.y + (kind === "tabs-vertical" ? 20 : 0),
      );
      expect(await labels()).toEqual(["Home", "Search", "Settings", ""]);
      await page.mouse.move(dragTo.x, dragTo.y, { steps: 5 });
      await page.mouse.up();
      expect(await labels()).toEqual(["Home", "Search", "Settings", ""]);
      await expect(editor).toBeFocused();
      await expect(editor).toHaveValue("");
      await page.keyboard.press("Escape");
      await page.keyboard.press("ControlOrMeta+z");
      expect(await labels()).toEqual(["Home", "Search", "Settings"]);

      const g = await geometry();
      await page.mouse.move(g.x + g.w, g.y + g.h / 2);
      await page.mouse.down();
      await page.mouse.move(g.x + g.w + 30, g.y + g.h / 2 + 20, { steps: 4 });
      await page.mouse.up();
      const resized = await geometry();
      expect(resized.w).toBeGreaterThan(g.w);
      expect(resized.h).toBeCloseTo(g.h);
      expect(await labels()).toHaveLength(3);
    }
  });
}

test("placing each tab component opens it for editing", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__wclib);
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForFunction(() => !!window.__wc);
  await page.waitForTimeout(200);
  let x = 350;
  for (const kind of ["tabs", "tabs-mobile", "tabs-vertical"] as const) {
    await page.keyboard.press("Escape");
    await page.evaluate((kind) => {
      window.__wc!.setMode("wireframe");
      window.__wc!.setTool("wire:" + kind);
    }, kind);
    await page.mouse.click(x, 400);
    await expect(page.getByTestId("text-editor")).toBeFocused();
    await expect(page.getByTestId("text-editor")).toHaveValue("Tab");
    x += 250;
  }
});
