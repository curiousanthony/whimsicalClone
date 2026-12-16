import { describe, expect, it } from "vitest";
import { Editor, resizeBounds } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { fitRect, zoomAt, screenToWorld } from "../src/lib/canvas/camera";

const P = (
  x: number,
  y: number,
  o: Partial<{ shiftKey: boolean; altKey: boolean; metaKey: boolean }> = {},
) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
  ...o,
});
const key = (k: string, o: Partial<{ metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...o,
});
function drag(e: Editor, from: [number, number], to: [number, number], o = {}) {
  e.pointerDown(P(...from, o));
  e.pointerMove(P((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, o));
  e.pointerMove(P(...to, o));
  e.pointerUp(P(...to, o));
}
function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1000, 800);
  return e;
}

describe("Editor: placeholder rectangle lifecycle (acceptance criterion)", () => {
  it("create, select, move, resize, duplicate, copy, paste, delete, undo, redo", () => {
    const e = setup();
    // create by drag with R
    e.keyDown(key("r"));
    drag(e, [100, 100], [244, 196]);
    expect(e.scene.size).toBe(1);
    const id = e.scene.data.order[0]!;
    expect(e.scene.get(id)).toMatchObject({ x: 96, y: 96, w: 144, h: 96 });
    expect([...e.scene.selection]).toEqual([id]);
    expect(e.tool).toBe("select");

    // a new diagram shape opens its text for typing (Whimsical); Esc leaves the text, Esc again deselects
    expect(e.editingId).toBe(id);
    e.keyDown(key("Escape"));
    e.keyDown(key("Escape"));
    expect(e.scene.selection.size).toBe(0);
    e.pointerDown(P(150, 150));
    e.pointerUp(P(150, 150));
    expect([...e.scene.selection]).toEqual([id]);

    // move (snaps to the 12 px grid)
    drag(e, [150, 150], [250, 210]);
    expect(e.scene.get(id)).toMatchObject({ x: 192, y: 156 });

    // resize from the bottom-right handle
    drag(e, [192 + 144, 156 + 96], [400, 300]);
    expect(e.scene.get(id)).toMatchObject({ w: 204, h: 144 });

    // duplicate
    e.keyDown(key("d", { metaKey: true }));
    expect(e.scene.size).toBe(2);
    const dup = [...e.scene.selection][0]!;
    expect(dup).not.toBe(id);
    expect(e.scene.get(dup)!.x).toBe(192 + 24);

    // copy / paste
    e.keyDown(key("c", { metaKey: true }));
    e.keyDown(key("v", { metaKey: true }));
    expect(e.scene.size).toBe(3);

    // delete
    e.keyDown(key("Backspace"));
    expect(e.scene.size).toBe(2);

    // undo everything back to empty, then redo all
    let n = 0;
    while (e.scene.canUndo) {
      e.keyDown(key("z", { metaKey: true }));
      n++;
    }
    expect(n).toBe(6);
    expect(e.scene.size).toBe(0);
    while (e.scene.canRedo) e.keyDown(key("z", { metaKey: true, shiftKey: true }));
    expect(e.scene.size).toBe(2);
    expect(e.scene.get(id)).toMatchObject({ x: 192, y: 156, w: 204, h: 144 });
  });

  it("a plain click with the rectangle tool drops a default rectangle", () => {
    const e = setup();
    e.setTool("rect");
    e.pointerDown(P(500, 400));
    e.pointerUp(P(500, 400));
    const el = e.scene.ordered()[0]!;
    expect(el.w).toBe(168);
    expect(el.h).toBe(96);
  });

  it("Esc while moving cancels and restores", () => {
    const e = setup();
    const el = e.addRect({ x: 0, y: 0, w: 100, h: 100 })!;
    e.pointerDown(P(50, 50));
    e.pointerMove(P(150, 150));
    expect(e.scene.get(el.id)!.x).not.toBe(0);
    e.keyDown(key("Escape"));
    expect(e.scene.get(el.id)!.x).toBe(0);
    e.pointerUp(P(150, 150));
    expect(e.scene.historySize).toBe(1);
  });

  it("⌥-drag duplicates", () => {
    const e = setup();
    const el = e.addRect({ x: 0, y: 0, w: 100, h: 100 })!;
    drag(e, [50, 50], [250, 50], { altKey: true });
    expect(e.scene.size).toBe(2);
    expect(e.scene.get(el.id)!.x).toBe(0);
  });

  it("shift-click adds to the selection; marquee selects", () => {
    const e = setup();
    const a = e.addRect({ x: 0, y: 0, w: 50, h: 50 })!;
    const b = e.addRect({ x: 200, y: 0, w: 50, h: 50 })!;
    const c = e.addRect({ x: 400, y: 400, w: 50, h: 50 })!;
    e.pointerDown(P(10, 10));
    e.pointerUp(P(10, 10));
    e.pointerDown(P(210, 10, { shiftKey: true }));
    e.pointerUp(P(210, 10, { shiftKey: true }));
    expect(new Set(e.scene.selection)).toEqual(new Set([a.id, b.id]));
    drag(e, [-20, -20], [300, 100]);
    expect(new Set(e.scene.selection)).toEqual(new Set([a.id, b.id]));
    drag(e, [380, 380], [600, 600]);
    expect([...e.scene.selection]).toEqual([c.id]);
  });

  it("groups select together; ⌘-click deep-selects", () => {
    const e = setup();
    const a = e.addRect({ x: 0, y: 0, w: 50, h: 50 })!;
    const b = e.addRect({ x: 100, y: 0, w: 50, h: 50 })!;
    e.selectAll();
    e.keyDown(key("g", { metaKey: true }));
    e.keyDown(key("Escape"));
    e.pointerDown(P(10, 10));
    e.pointerUp(P(10, 10));
    expect(new Set(e.scene.selection)).toEqual(new Set([a.id, b.id]));
    e.keyDown(key("Escape"));
    e.pointerDown(P(110, 10, { metaKey: true }));
    e.pointerUp(P(110, 10, { metaKey: true }));
    expect([...e.scene.selection]).toEqual([b.id]);
    e.selectAll();
    e.keyDown(key("g", { metaKey: true, shiftKey: true }));
    expect(e.scene.get(a.id)!.groupIds).toEqual([]);
  });

  it("z-order: ] [ ⌘] ⌘[", () => {
    const e = setup();
    const a = e.addRect({ x: 0, y: 0, w: 50, h: 50 })!;
    const b = e.addRect({ x: 0, y: 0, w: 50, h: 50 })!;
    const c = e.addRect({ x: 0, y: 0, w: 50, h: 50 })!;
    e.scene.setSelection([a.id]);
    e.keyDown(key("]"));
    expect(e.scene.data.order).toEqual([b.id, c.id, a.id]);
    e.keyDown(key("[", { metaKey: true }));
    expect(e.scene.data.order).toEqual([b.id, a.id, c.id]);
    e.keyDown(key("["));
    expect(e.scene.data.order).toEqual([a.id, b.id, c.id]);
    e.keyDown(key("]", { metaKey: true }));
    expect(e.scene.data.order).toEqual([b.id, a.id, c.id]);
  });

  it("arrow keys nudge (⇧ = one grid step)", () => {
    const e = setup();
    const a = e.addRect({ x: 0, y: 0, w: 50, h: 50 })!;
    e.keyDown(key("ArrowRight"));
    e.keyDown(key("ArrowDown", { shiftKey: true }));
    expect(e.scene.get(a.id)).toMatchObject({ x: 1, y: 12 });
  });

  it("zoom keys work by typed character, around the viewport centre", () => {
    const e = setup();
    e.keyDown(key("=")); // AZERTY: unshifted
    expect(e.camera.zoom).toBe(1.25);
    e.keyDown(key("-"));
    e.keyDown(key("-"));
    expect(e.camera.zoom).toBe(0.75);
    e.keyDown(key("0", { shiftKey: true })); // AZERTY: ⇧à
    expect(e.camera.zoom).toBe(1);
    e.addRect({ x: 2000, y: 2000, w: 100, h: 100 });
    e.keyDown(key("1", { shiftKey: true }));
    const c = screenToWorld(e.camera, { x: 500, y: 400 });
    expect(c.x).toBeCloseTo(2050);
    expect(c.y).toBeCloseTo(2050);
  });

  it("modes: W enters wireframe, H enters drawing, Q and Esc leave", () => {
    const e = setup();
    e.keyDown(key("w"));
    expect(e.mode).toBe("wireframe");
    e.keyDown(key("q"));
    expect(e.mode).toBe("diagram");
    e.keyDown(key("h"));
    expect(e.mode).toBe("drawing");
    e.keyDown(key("e"));
    expect(e.draw.tool).toBe("eraser");
    e.keyDown(key("Escape"));
    expect(e.mode).toBe("diagram");
    e.keyDown(key("s"));
    expect(e.tool).toBe("shapes");
    e.keyDown(key("Escape"));
    expect(e.tool).toBe("select");
  });

  it("space-drag pans; ⌘+wheel zooms toward the cursor", () => {
    const e = setup();
    e.keyDown(key(" "));
    drag(e, [100, 100], [150, 130]);
    e.keyUp(key(" "));
    expect(e.camera).toMatchObject({ ox: 50, oy: 30 });
    const before = screenToWorld(e.camera, { x: 300, y: 200 });
    e.handleWheel({
      x: 300,
      y: 200,
      deltaX: 0,
      deltaY: -40,
      deltaMode: 0,
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
    });
    expect(e.camera.zoom).toBeGreaterThan(1);
    const after = screenToWorld(e.camera, { x: 300, y: 200 });
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });
});

describe("camera and resize maths", () => {
  it("zoomAt keeps the anchor fixed and clamps", () => {
    const c = zoomAt({ ox: 0, oy: 0, zoom: 1 }, 100, { x: 10, y: 10 });
    expect(c.zoom).toBe(4);
  });
  it("fitRect centres the bounds", () => {
    const c = fitRect({ x: 0, y: 0, w: 100, h: 100 }, 1000, 800);
    expect(c.zoom).toBe(1);
    expect(c.ox).toBe(450);
  });
  it("resize keeps aspect with shift and resizes from centre with alt", () => {
    const b0 = { x: 0, y: 0, w: 200, h: 100 };
    expect(resizeBounds(b0, "se", { x: 400, y: 120 }, { keepAspect: true })).toEqual({
      x: 0,
      y: 0,
      w: 400,
      h: 200,
    });
    expect(resizeBounds(b0, "e", { x: 300, y: 50 }, { fromCenter: true })).toEqual({
      x: -100,
      y: 0,
      w: 400,
      h: 100,
    });
  });
});
