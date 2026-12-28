import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { worldToScreen } from "../src/lib/canvas/camera";
import { snapSpacing } from "../src/lib/canvas/snapping";
import { makeShape, makeConnector } from "../src/lib/canvas/elements";
import { dotPositions } from "../src/lib/canvas/renderer";
import type { ConnectorElement, ShapeElement } from "../src/lib/canvas/types";

const P = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});
function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  return e;
}
const rect = (x: number, y: number, w = 120, h = 72) => makeShape("rect", { x, y, w, h });

describe("equal-spacing snapping", () => {
  it("snaps a third rectangle to the same gap as the two before it", () => {
    const a = { x: 0, y: 0, w: 100, h: 60 };
    const b = { x: 140, y: 0, w: 100, h: 60 }; // gap 40
    const c = { x: 283, y: 0, w: 100, h: 60 }; // gap 43 → snap to 280
    const r = snapSpacing(c, [a, b], 6);
    expect(r.snappedX).toBe(true);
    expect(r.dx).toBe(-3);
    expect(r.guides.filter((g) => g.spacing)).toHaveLength(2);
  });

  it("centres a box between two neighbours with equal gaps", () => {
    const a = { x: 0, y: 0, w: 100, h: 60 };
    const b = { x: 400, y: 0, w: 100, h: 60 };
    const m = { x: 203, y: 0, w: 100, h: 60 };
    const r = snapSpacing(m, [a, b], 6);
    expect(r.dx).toBe(-3);
  });

  it("works vertically too and ignores far boxes", () => {
    const a = { x: 0, y: 0, w: 100, h: 60 };
    const b = { x: 0, y: 90, w: 100, h: 60 };
    const c = { x: 0, y: 184, w: 100, h: 60 };
    expect(snapSpacing(c, [a, b], 6).dy).toBe(-4);
    expect(snapSpacing({ x: 0, y: 220, w: 100, h: 60 }, [a, b], 6).snappedY).toBe(false);
  });

  it("dragging the third rectangle on the canvas locks equal spacing and shows spacing guides", () => {
    const e = setup();
    const a = rect(100, 300);
    const b = rect(280, 300); // gap 60
    const c = rect(470, 300);
    e.scene.transact("add", (tx) => [a, b, c].forEach((s) => tx.add(s)));
    const from = worldToScreen(e.camera, { x: c.x + 20, y: c.y + 20 });
    // move left so the gap to b is 57 (3px off 60)
    const to = { x: from.x - 13, y: from.y };
    e.pointerDown(P(from.x, from.y));
    e.pointerMove(P(to.x, to.y));
    expect(e.guides.some((g) => g.spacing)).toBe(true);
    e.pointerUp(P(to.x, to.y));
    const moved = e.scene.get(c.id)!;
    expect(moved.x - (b.x + b.w)).toBe(60);
  });
});

describe("quick-add tree branches", () => {
  function host(e: Editor) {
    const s = rect(200, 300, 160, 96);
    e.scene.transact("add", (tx) => tx.add(s));
    e.scene.setSelection([s.id]);
    return e.scene.get(s.id)! as ShapeElement;
  }
  function hoverDot(e: Editor, el: ShapeElement, side: "right" | "bottom") {
    const p = dotPositions(e.camera, el)[side];
    const o = side === "right" ? 4 : 0;
    e.pointerMove(P(p.x + o, p.y + (side === "bottom" ? 4 : 0)));
    return p;
  }

  it("right trigger: straight while free, then stacks siblings below with a branch preview", () => {
    const e = setup();
    const s = host(e);
    hoverDot(e, s, "right");
    expect(e.hoverDot).toBe("right");
    expect(e.quickAddPreview()!.branched).toBe(false);
    const first = e.quickAdd(s.id, "right")!;
    expect(first.x).toBe(s.x + s.w + 96);
    expect(first.y).toBe(s.y);
    e.scene.setSelection([s.id]);
    hoverDot(e, s, "right");
    expect(e.hoverDot).toBe("right");
    const pv = e.quickAddPreview()!;
    expect(pv.branched).toBe(true);
    expect(pv.ghost!.x).toBe(first.x);
    expect(pv.ghost!.y).toBe(first.y + first.h + 56);
    const second = e.quickAdd(s.id, "right")!;
    expect([second.x, second.y]).toEqual([pv.ghost!.x, pv.ghost!.y]);
    const conn = e.scene
      .ordered()
      .filter((c): c is ConnectorElement => c.type === "connector")
      .find((c) => c.end.id === second.id)!;
    expect(conn.start.side).toBe("right");
    expect(conn.end.side).toBe("left");
    expect(conn.points.length).toBeGreaterThan(2);
    e.scene.setSelection([s.id]);
    const third = e.quickAdd(s.id, "right")!;
    expect(third.y).toBe(second.y + second.h + 56);
  });

  it("bottom trigger: branches to the right, then to the left, entering from the top", () => {
    const e = setup();
    const s = host(e);
    const below = e.quickAdd(s.id, "bottom")!;
    expect(below.y).toBe(s.y + s.h + 96);
    e.scene.setSelection([s.id]);
    hoverDot(e, s, "bottom");
    expect(e.hoverDot).toBe("bottom");
    const pv = e.quickAddPreview()!;
    expect(pv.branched).toBe(true);
    expect(pv.ghost!.x).toBe(below.x + below.w + 56);
    expect(pv.ghost!.y).toBe(below.y);
    const right = e.quickAdd(s.id, "bottom")!;
    expect([right.x, right.y]).toEqual([pv.ghost!.x, pv.ghost!.y]);
    const conn = e.scene
      .ordered()
      .filter((c): c is ConnectorElement => c.type === "connector")
      .find((c) => c.end.id === right.id)!;
    expect(conn.end.side).toBe("top");
    e.scene.setSelection([s.id]);
    const left = e.quickAdd(s.id, "bottom")!;
    expect(left.x).toBe(below.x - below.w - 56);
  });
});

describe("connector labels", () => {
  it("double-clicking a connector edits its label", () => {
    const e = setup();
    const a = rect(100, 300);
    const b = rect(500, 300);
    const c = makeConnector({ id: a.id, side: "right", x: 0, y: 0 }, { id: b.id, side: "left", x: 0, y: 0 });
    e.scene.transact("add", (tx) => {
      tx.add(a);
      tx.add(b);
      tx.add(c);
    });
    const mid = worldToScreen(e.camera, { x: 360, y: 336 });
    e.doubleClick(P(mid.x, mid.y));
    expect(e.editingId).toBe(c.id);
    e.setEditText("Test");
    e.stopEditing();
    expect((e.scene.get(c.id) as ConnectorElement).text).toBe("Test");
    // clicking the label text (in the gap of the line) still selects the connector
    const hit = e.hitTest({ x: 360, y: 336 });
    expect(hit?.id).toBe(c.id);
  });
});
