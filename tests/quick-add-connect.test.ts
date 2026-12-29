import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { makeConnector, makeSection, makeShape, makeSticky } from "../src/lib/canvas/elements";
import { dotPositions } from "../src/lib/canvas/renderer";
import { findQuickAddTarget, OPPOSITE_SIDE, QUICK_ADD_CONNECT_DISTANCE } from "../src/lib/canvas/quickAdd";
import type { BoardElement, ConnectorElement, Side } from "../src/lib/canvas/types";

const P = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});
const sides: Side[] = ["top", "right", "bottom", "left"];

function fixture() {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  const src = makeShape("rect", { x: 600, y: 400, w: 192, h: 96 }, { text: "Source" });
  add(e, src);
  e.scene.setSelection([src.id]);
  return { e, src };
}
function add(e: Editor, ...els: BoardElement[]) {
  e.scene.transact("add", (tx) => els.forEach((el) => tx.add(el)));
}
function beside(src: BoardElement, side: Side, gap = 72, offset = 0) {
  const vertical = side === "top" || side === "bottom";
  const sign = side === "top" || side === "left" ? -1 : 1;
  return makeShape(
    "rect",
    {
      x: src.x + (vertical ? offset : sign * (src.w + gap)),
      y: src.y + (vertical ? sign * (src.h + gap) : offset),
      w: src.w,
      h: src.h,
    },
    { text: "Target" },
  );
}
function link(a: BoardElement, b: BoardElement) {
  return makeConnector({ id: a.id, side: null, x: a.x, y: a.y }, { id: b.id, side: null, x: b.x, y: b.y });
}
const connectors = (e: Editor) =>
  e.scene.ordered().filter((el): el is ConnectorElement => el.type === "connector");
const target = (e: Editor, src: BoardElement, side: Side) => findQuickAddTarget(src, side, e.scene.ordered());
function hover(e: Editor, src: BoardElement, side: Side) {
  e.scene.setSelection([src.id]);
  const p = dotPositions(e.camera, e.scene.get(src.id)!)[side];
  const d = { top: [0, -4], bottom: [0, 4], left: [-4, 0], right: [4, 0] }[side]!;
  const q = { x: p.x + d[0]!, y: p.y + d[1]! };
  e.pointerMove(P(q.x, q.y));
  return q;
}
function click(e: Editor, p: { x: number; y: number }) {
  e.pointerDown(P(p.x, p.y));
  e.pointerUp(P(p.x, p.y));
}

describe.each(sides)("quick add connects to an existing shape: %s", (side) => {
  it("previews a straight connector and creates exactly that connector in one undo step", () => {
    const { e, src } = fixture();
    const t = beside(src, side);
    add(e, t);
    const before = e.scene.toJSON();
    const p = hover(e, src, side);
    const preview = e.quickAddPreview()!;
    expect(preview.ghost).toBeNull();
    expect(preview.branched).toBe(false);
    expect(preview.target?.id).toBe(t.id);
    expect(preview.connector.start).toMatchObject({ id: src.id, side });
    expect(preview.connector.end).toMatchObject({ id: t.id, side: OPPOSITE_SIDE[side] });
    expect(preview.connector.arrowEnd).toBe("arrow");
    expect(preview.connector.points).toHaveLength(2);

    const history = e.scene.historySize;
    click(e, p);
    expect(e.scene.ordered().filter((el) => el.type === "shape")).toHaveLength(2);
    expect(connectors(e)).toHaveLength(1);
    const c = connectors(e)[0]!;
    expect(c.start).toEqual(preview.connector.start);
    expect(c.end).toEqual(preview.connector.end);
    expect(c.points).toEqual(preview.connector.points);
    expect(c.routing).toBe("elbow");
    expect(e.editingId).toBeNull();
    expect(e.scene.get(t.id)).toEqual(t);
    expect([...e.scene.selection]).toEqual([src.id]);
    expect(e.scene.historySize).toBe(history + 1);
    // The pointer is still on the handle: show the result, not an immediate branch preview.
    expect(e.quickAddPreview()).toBeNull();

    e.scene.undo();
    expect(e.scene.toJSON()).toEqual(before);
    e.scene.redo();
    expect(connectors(e)).toHaveLength(1);
  });

  it("uses an elbow for an offset shape", () => {
    const { e, src } = fixture();
    const t = beside(src, side, 96, 48);
    add(e, t);
    hover(e, src, side);
    const pv = e.quickAddPreview()!;
    expect(pv.target?.id).toBe(t.id);
    expect(pv.connector.points.length).toBeGreaterThan(2);
    const pts = pv.connector.points;
    for (let i = 1; i < pts.length; i++)
      expect(pts[i]!.x === pts[i - 1]!.x || pts[i]!.y === pts[i - 1]!.y).toBe(true);
    e.quickAdd(src.id, side);
    expect(connectors(e)[0]!.points).toEqual(pts);
  });

  it.each([false, true])("connects when dragging toward the target (drop on target: %s)", (onto) => {
    const { e, src } = fixture();
    const t = beside(src, side);
    add(e, t);
    const p = hover(e, src, side);
    const centre = { x: t.x + t.w / 2, y: t.y + t.h / 2 };
    const d = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[side]!;
    const end = onto ? centre : { x: p.x + d[0]! * 24, y: p.y + d[1]! * 24 };
    const history = e.scene.historySize;
    e.pointerDown(P(p.x, p.y));
    e.pointerMove(P(end.x, end.y));
    expect(e.targetId).toBe(t.id);
    expect(connectors(e)[0]!.end).toMatchObject({ id: t.id, side: OPPOSITE_SIDE[side] });
    e.pointerUp(P(end.x, end.y));
    expect(connectors(e)).toHaveLength(1);
    expect(connectors(e)[0]!.end).toMatchObject({ id: t.id, side: OPPOSITE_SIDE[side] });
    expect(e.scene.ordered().filter((el) => el.type === "shape")).toHaveLength(2);
    expect(e.scene.historySize).toBe(history + 1);
  });

  it("still previews and creates a new editable shape when that side is empty", () => {
    const { e, src } = fixture();
    // A shape on the opposite side must not affect this side.
    add(e, beside(src, OPPOSITE_SIDE[side]));
    const p = hover(e, src, side);
    const pv = e.quickAddPreview()!;
    expect(pv.target).toBeUndefined();
    expect(pv.ghost).not.toBeNull();
    click(e, p);
    const c = connectors(e)[0]!;
    const added = e.scene.get(c.end.id!)!;
    expect([added.x, added.y]).toEqual([pv.ghost!.x, pv.ghost!.y]);
    expect(e.editingId).toBe(added.id);
    expect(e.scene.ordered().filter((el) => el.type === "shape")).toHaveLength(3);
  });

  it("creates a branch instead of duplicating a connection from the same source", () => {
    const { e, src } = fixture();
    const t = beside(src, side);
    add(e, t);
    add(e, link(src, t));
    const p = hover(e, src, side);
    const pv = e.quickAddPreview()!;
    expect(pv.target).toBeUndefined();
    expect(pv.ghost).not.toBeNull();
    expect(pv.branched).toBe(true);
    click(e, p);
    expect(connectors(e)).toHaveLength(2);
    expect(connectors(e).filter((c) => c.start.id === src.id && c.end.id === t.id)).toHaveLength(1);
    expect(e.scene.ordered().filter((el) => el.type === "shape")).toHaveLength(3);
  });

  it("connects to a shape that is connected to other shapes or points back to the source", () => {
    const { e, src } = fixture();
    const t = beside(src, side);
    const other = makeShape("rect", { x: 1200, y: 100, w: 100, h: 80 });
    add(e, t, other);
    add(e, link(other, t), link(t, other));
    expect(target(e, src, side)?.id).toBe(t.id);
    add(e, link(t, src));
    expect(target(e, src, side)?.id).toBe(t.id);
  });

  it("ignores shapes beyond the distance limit or outside the direction band", () => {
    const { e, src } = fixture();
    const far = beside(src, side, QUICK_ADD_CONNECT_DISTANCE + 1);
    const outside = beside(src, side, 72, side === "top" || side === "bottom" ? src.w : src.h);
    add(e, far, outside);
    expect(target(e, src, side)).toBeNull();
    const edge = beside(src, side, QUICK_ADD_CONNECT_DISTANCE);
    add(e, edge);
    expect(target(e, src, side)?.id).toBe(edge.id);
  });
});

describe("quick add target selection", () => {
  it("chooses the nearest shape regardless of paint order", () => {
    const { e, src } = fixture();
    const near = beside(src, "top", 48);
    const far = beside(src, "top", 240);
    add(e, near, far);
    expect(target(e, src, "top")?.id).toBe(near.id);
  });

  it("breaks distance ties in favour of the shape on the handle's centre line", () => {
    const { e, src } = fixture();
    const wide = { ...src, w: 400 };
    e.scene.transact("resize", (tx) => tx.update(src.id, { w: wide.w }));
    const left = makeShape("rect", { x: 600, y: 260, w: 100, h: 60 });
    const centre = makeShape("rect", { x: 750, y: 260, w: 100, h: 60 });
    add(e, centre, left);
    expect(target(e, e.scene.get(src.id)!, "top")?.id).toBe(centre.id);
  });

  it("does not connect through an already connected shape", () => {
    const { e, src } = fixture();
    const near = beside(src, "right", 48);
    const far = beside(src, "right", 300);
    add(e, near, far);
    add(e, link(src, near));
    expect(target(e, src, "right")).toBeNull();
    const branch = e.quickAdd(src.id, "right")!;
    expect(branch.id).not.toBe(near.id);
    expect(connectors(e)).toHaveLength(2);
  });

  it("connects to another shape beside an already connected one", () => {
    const { e, src } = fixture();
    const a = makeShape("rect", { x: 600, y: 280, w: 70, h: 60 });
    const b = makeShape("rect", { x: 722, y: 260, w: 70, h: 60 });
    add(e, a, b);
    add(e, link(src, a));
    expect(target(e, src, "top")?.id).toBe(b.id);
  });

  it("ignores sections and shapes overlapping the source, and keeps sticky notes unconnected", () => {
    const { e, src } = fixture();
    add(
      e,
      makeSection({ x: 550, y: 200, w: 300, h: 180 }),
      makeShape("rect", { x: 600, y: 380, w: 60, h: 40 }),
    );
    expect(target(e, src, "top")).toBeNull();

    const sticky = makeSticky({ x: 100, y: 200, w: 120, h: 120 });
    const next = makeShape("rect", { x: 100, y: 80, w: 120, h: 80 });
    add(e, sticky, next);
    const added = e.quickAdd(sticky.id, "top")!;
    expect(added.type).toBe("sticky");
    expect(connectors(e)).toHaveLength(0);
  });
});

describe("quick add review fixes", () => {
  function drag(e: Editor, from: { x: number; y: number }, to: { x: number; y: number }) {
    e.pointerDown(P(from.x, from.y));
    e.pointerMove(P(to.x, to.y));
    e.pointerUp(P(to.x, to.y));
  }

  it("keeps the source selected when a drag ends on the suggested target, like a click", () => {
    const { e, src } = fixture();
    const t = beside(src, "top");
    add(e, t);
    const p = hover(e, src, "top");
    drag(e, p, { x: p.x, y: p.y - 30 });
    expect(connectors(e)).toHaveLength(1);
    expect(connectors(e)[0]!.end.id).toBe(t.id);
    expect([...e.scene.selection]).toEqual([src.id]);
  });

  it("still selects the connector when a drag drops on a different element", () => {
    const { e, src } = fixture();
    const t = beside(src, "top");
    const other = makeShape("rect", { x: 1000, y: 420, w: 120, h: 80 });
    add(e, t, other);
    const p = hover(e, src, "top");
    drag(e, p, { x: other.x + other.w / 2, y: other.y + other.h / 2 });
    const c = connectors(e);
    expect(c).toHaveLength(1);
    expect(c[0]!.end.id).toBe(other.id);
    expect([...e.scene.selection]).toEqual([c[0]!.id]);
  });

  it("connects a short drag onto a nearby suggested target", () => {
    const { e, src } = fixture();
    const t = makeShape("rect", { x: 804, y: 400, w: 192, h: 96 });
    add(e, t);
    const p = hover(e, src, "right");
    drag(e, p, { x: p.x + 3, y: p.y });
    expect(connectors(e)).toHaveLength(1);
    expect(connectors(e)[0]!.end.id).toBe(t.id);
    expect([...e.scene.selection]).toEqual([src.id]);
  });

  it("does not route through a connected shape whose band misses the target", () => {
    const { e, src } = fixture();
    const a = makeShape("rect", { x: 600, y: 280, w: 110, h: 110 });
    const b = makeShape("rect", { x: 722, y: 260, w: 70, h: 60 });
    add(e, a, b);
    add(e, link(src, a));
    expect(target(e, src, "top")).toBeNull();
  });

  it.each([0, 2, 6])("skips a target only %s px away, where the arrow would reverse or loop", (gap) => {
    const { e, src } = fixture();
    add(e, beside(src, "top", gap));
    expect(target(e, src, "top")).toBeNull();
    const { e: e2, src: s2 } = fixture();
    add(e2, beside(s2, "bottom", gap, 80));
    expect(target(e2, s2, "bottom")).toBeNull();
  });

  it("still connects a target 7 px away with a forward arrow", () => {
    const { e, src } = fixture();
    const t = beside(src, "top", 7);
    add(e, t);
    expect(target(e, src, "top")?.id).toBe(t.id);
    hover(e, src, "top");
    const pts = e.quickAddPreview()!.connector.points;
    expect(pts[pts.length - 1]!.y).toBeLessThan(pts[0]!.y);
  });
});
