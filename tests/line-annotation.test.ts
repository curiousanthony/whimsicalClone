import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import type { FrameElement, WireElement } from "../src/lib/canvas/types";
import {
  annotationArrowStart,
  annotationArrowTip,
  lineEndpointsOf,
  makeWire,
  snapLinePoint,
} from "../src/lib/canvas/wireframe";

const key = (k: string, extra: Partial<KeyboardEvent> = {}) => ({
  key: k,
  shiftKey: false,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...extra,
});

const pt = (x: number, y: number, extra: Partial<{ shiftKey: boolean; metaKey: boolean }> = {}) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
  ...extra,
});

function setup(): Editor {
  const ed = new Editor(new Scene());
  ed.setCamera({ zoom: 1, ox: 0, oy: 0 });
  ed.setMode("wireframe");
  return ed;
}

function click(
  ed: Editor,
  x: number,
  y: number,
  extra: Partial<{ shiftKey: boolean; metaKey: boolean }> = {},
) {
  ed.pointerMove(pt(x, y, extra));
  ed.pointerDown(pt(x, y, extra));
  ed.pointerUp(pt(x, y, extra));
}

function drag(
  ed: Editor,
  from: [number, number],
  to: [number, number],
  extra: Partial<{ shiftKey: boolean; metaKey: boolean }> = {},
) {
  ed.pointerMove(pt(from[0], from[1], extra));
  ed.pointerDown(pt(from[0], from[1], extra));
  ed.pointerMove(pt(to[0], to[1], extra));
  ed.pointerUp(pt(to[0], to[1], extra));
}

describe("Line component UX", () => {
  it("snapLinePoint snaps within ~10° of horizontal or vertical and allows free angles with Shift", () => {
    const a = { x: 100, y: 100 };
    // ~5.7° off horizontal -> snaps horizontal
    expect(snapLinePoint(a, { x: 400, y: 130 }, false)).toEqual({ x: 400, y: 100 });
    // ~5.7° off vertical -> snaps vertical
    expect(snapLinePoint(a, { x: 130, y: 400 }, false)).toEqual({ x: 100, y: 400 });
    // 45° diagonal -> stays diagonal
    expect(snapLinePoint(a, { x: 250, y: 250 }, false)).toEqual({ x: 250, y: 250 });
    // Shift disables snapping even within 10°
    expect(snapLinePoint(a, { x: 400, y: 130 }, true)).toEqual({ x: 400, y: 130 });
  });

  it("preview and click-placement inside a frame size the horizontal line symmetrically from mouse distance", () => {
    const ed = setup();
    ed.setTool("frame:desktop");
    click(ed, 600, 400);
    const frame = ed.scene.ordered().find((e) => e.type === "frame") as FrameElement;
    const cx = frame.x + frame.w / 2;

    ed.keyDown(key("l"));
    // Near center -> short line (2 * 50 = 100)
    ed.pointerMove(pt(cx + 50, frame.y + 200));
    const ghostNear = ed.placementGhost() as WireElement;
    expect(ghostNear.kind).toBe("line");
    expect(ghostNear.w).toBe(100);
    expect(ghostNear.x + ghostNear.w / 2).toBeCloseTo(cx, 0);

    // Farther from center -> wider line (2 * 220 = 440)
    ed.pointerMove(pt(cx - 220, frame.y + 200));
    const ghostFar = ed.placementGhost() as WireElement;
    expect(ghostFar.w).toBe(440);

    // Clicking places it at that exact width
    click(ed, cx - 220, frame.y + 200);
    const placed = ed.scene.ordered().find((e) => e.type === "wire" && e.kind === "line") as WireElement;
    expect(placed.w).toBe(440);
    expect(placed.x + placed.w / 2).toBeCloseTo(cx, 0);
  });

  it("drag-to-draw and endpoint dragging snap within 10° unless Shift is held", () => {
    const ed = setup();
    ed.keyDown(key("l"));
    drag(ed, [100, 200], [400, 220]); // ~3.8° -> snaps horizontal
    const line = ed.scene.ordered().find((e) => e.type === "wire" && e.kind === "line") as WireElement;
    const ep = lineEndpointsOf(line);
    expect(ep.p1.y).toBe(ep.p2.y);

    // Drag p2 endpoint slightly off horizontal -> still snaps horizontal
    ed.scene.setSelection([line.id]);
    drag(ed, [ep.p2.x, ep.p2.y], [500, ep.p1.y + 15]);
    const afterSnap = lineEndpointsOf(ed.scene.get(line.id) as WireElement);
    expect(afterSnap.p2.y).toBe(afterSnap.p1.y);

    // Drag p2 with Shift held -> allows shallow angle freely
    drag(ed, [afterSnap.p2.x, afterSnap.p2.y], [500, afterSnap.p1.y + 15], { shiftKey: true });
    const afterShift = lineEndpointsOf(ed.scene.get(line.id) as WireElement);
    expect(afterShift.p2.y).toBe(afterShift.p1.y + 15);
  });
});

describe("Annotation component UX", () => {
  it("defaults to a 48x48 purple numbered rounded square", () => {
    const el = makeWire("annotation", { x: 100, y: 100, w: 48, h: 48 });
    expect(el.w).toBe(48);
    expect(el.h).toBe(48);
    expect(el.showNumber).toBe(true);
    expect(el.style.stroke).toBe("#9333ea");
  });

  it("arrow starts from the side or corner facing its tip and never crosses the box", () => {
    const el = makeWire("annotation", { x: 100, y: 100, w: 48, h: 48 });
    // Right
    expect(annotationArrowStart(el, { x: 220, y: 124 })).toEqual({ x: 148, y: 124 });
    // Below
    expect(annotationArrowStart(el, { x: 124, y: 240 })).toEqual({ x: 124, y: 148 });
    // Left
    expect(annotationArrowStart(el, { x: 20, y: 124 })).toEqual({ x: 100, y: 124 });
    // Above
    expect(annotationArrowStart(el, { x: 124, y: 20 })).toEqual({ x: 124, y: 100 });
    // Diagonal bottom-right -> exits at bottom-right corner
    expect(annotationArrowStart(el, { x: 224, y: 224 })).toEqual({ x: 148, y: 148 });
    // Inside box -> null
    expect(annotationArrowStart(el, { x: 124, y: 124 })).toBeNull();
    // Default tip is to the right
    expect(annotationArrowTip(el)).toEqual({ x: 168, y: 124 });
  });
});
