import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import type { BoardElement } from "../src/lib/canvas/types";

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
const key = (k: string, o: Partial<{ metaKey: boolean; shiftKey: boolean }> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...o,
});
function setup(mode: "wireframe" | "diagram" = "wireframe") {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1600, 1200);
  e.setMode(mode);
  return e;
}
function click(e: Editor, x: number, y: number) {
  e.pointerDown(P(x, y));
  e.pointerUp(P(x, y));
}
function drag(e: Editor, from: [number, number], to: [number, number]) {
  e.pointerDown(P(...from));
  e.pointerMove(P((from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
  e.pointerMove(P(...to));
  e.pointerUp(P(...to));
}
const all = (e: Editor) => e.scene.ordered();
const pos = (e: Editor, id: string) => {
  const el = e.scene.get(id)!;
  return { x: el.x, y: el.y };
};
/** Places a wireframe component with a letter key by clicking. */
function place(e: Editor, k: string, x: number, y: number) {
  e.keyDown(key(k));
  click(e, x, y);
  e.keyDown(key("Escape"));
  const el = all(e).at(-1)!;
  e.scene.setSelection([]);
  return el;
}
function rect(e: Editor, a: [number, number], b: [number, number]) {
  e.keyDown(key("r"));
  drag(e, a, b);
  e.keyDown(key("Escape"));
  const el = all(e)
    .filter((x) => x.type === "shape")
    .at(-1)!;
  e.scene.setSelection([]);
  return el;
}
const order = (e: Editor) => e.scene.data.order;
const above = (e: Editor, a: BoardElement, b: BoardElement) =>
  order(e).indexOf(a.id) > order(e).indexOf(b.id);

describe("wireframe rectangles carry what sits inside", () => {
  it("moving a rectangle moves the components fully inside it, in one undo step", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 300, 300);
    const inp = place(e, "p", 360, 400);
    const outside = place(e, "b", 900, 300);
    drag(e, [r.x + 3, r.y + 3], [r.x + 103, r.y + 53]);
    expect(pos(e, r.id)).toEqual({ x: r.x + 100, y: r.y + 50 });
    expect(pos(e, b.id)).toEqual({ x: b.x + 100, y: b.y + 50 });
    expect(pos(e, inp.id)).toEqual({ x: inp.x + 100, y: inp.y + 50 });
    expect(pos(e, outside.id)).toEqual({ x: outside.x, y: outside.y });
    e.undo();
    expect(pos(e, r.id)).toEqual({ x: r.x, y: r.y });
    expect(pos(e, b.id)).toEqual({ x: b.x, y: b.y });
    expect(pos(e, inp.id)).toEqual({ x: inp.x, y: inp.y });
  });

  it("a rectangle drawn over existing elements brings them to the front and carries them", () => {
    const e = setup();
    const b = place(e, "b", 400, 350);
    const r = rect(e, [b.x - 60, b.y - 60], [b.x + b.w + 60, b.y + b.h + 60]);
    expect(above(e, b, r)).toBe(true);
    // clicking the button selects the button, not the rectangle behind it
    click(e, b.x + b.w / 2, b.y + b.h / 2);
    expect([...e.scene.selection]).toEqual([b.id]);
    e.scene.setSelection([]);
    drag(e, [r.x + 3, r.y + 3], [r.x + 53, r.y + 3]);
    expect(pos(e, b.id).x).toBe(b.x + 50);
  });

  it("dropping an element inside links it; dragging it out releases it", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 900, 300);
    drag(e, [b.x + 10, b.y + 10], [350, 320]);
    const dropped = e.scene.get(b.id)!;
    expect(dropped.x).toBeGreaterThan(r.x);
    drag(e, [r.x + 3, r.y + 3], [r.x + 43, r.y + 3]);
    expect(e.scene.get(b.id)!.x).toBe(dropped.x + 40);
    // drag the button out
    const cur = e.scene.get(b.id)!;
    drag(e, [cur.x + 10, cur.y + 10], [cur.x + 10 + 700, cur.y + 10]);
    const out = e.scene.get(b.id)!;
    const r2 = e.scene.get(r.id)!;
    drag(e, [r2.x + 3, r2.y + 3], [r2.x + 33, r2.y + 3]);
    expect(pos(e, b.id)).toEqual({ x: out.x, y: out.y });
  });

  it("an element only partly inside is not carried", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 580, 300);
    expect(b.x + b.w).toBeGreaterThan(r.x + r.w);
    drag(e, [r.x + 3, r.y + 3], [r.x + 53, r.y + 3]);
    expect(pos(e, b.id)).toEqual({ x: b.x, y: b.y });
  });

  it("nested rectangles carry their own children", () => {
    const e = setup();
    const outer = rect(e, [100, 100], [900, 800]);
    const inner = rect(e, [200, 200], [500, 450]);
    const b = place(e, "b", 300, 300);
    const other = place(e, "b", 650, 300);
    expect(above(e, inner, outer)).toBe(true);
    expect(above(e, b, inner)).toBe(true);
    // move inner: carries b, not other
    drag(e, [inner.x + 3, inner.y + 3], [inner.x + 33, inner.y + 23]);
    expect(pos(e, b.id)).toEqual({ x: b.x + 30, y: b.y + 20 });
    expect(pos(e, other.id)).toEqual({ x: other.x, y: other.y });
    expect(pos(e, outer.id)).toEqual({ x: outer.x, y: outer.y });
    // move outer: carries inner, b and other
    const b1 = e.scene.get(b.id)!;
    const i1 = e.scene.get(inner.id)!;
    drag(e, [outer.x + 3, outer.y + 3], [outer.x + 53, outer.y + 3]);
    expect(pos(e, inner.id)).toEqual({ x: i1.x + 50, y: i1.y });
    expect(pos(e, b.id)).toEqual({ x: b1.x + 50, y: b1.y });
    expect(pos(e, other.id)).toEqual({ x: other.x + 50, y: other.y });
  });

  it("resizing the rectangle leaves its children where they are", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 300, 300);
    e.scene.setSelection([r.id]);
    drag(e, [r.x + r.w, r.y + r.h], [r.x + r.w + 80, r.y + r.h + 60]);
    expect(e.scene.get(r.id)!.w).toBe(r.w + 80);
    expect(pos(e, b.id)).toEqual({ x: b.x, y: b.y });
  });

  it("deleting the rectangle keeps its children", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 300, 300);
    e.scene.setSelection([r.id]);
    e.deleteSelection();
    expect(e.scene.get(r.id)).toBeUndefined();
    expect(e.scene.get(b.id)).toBeDefined();
  });

  it("arrow keys nudge the rectangle with its children", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 300, 300);
    e.scene.setSelection([r.id]);
    e.keyDown(key("ArrowRight"));
    expect(e.scene.get(r.id)!.x).toBe(r.x + 1);
    expect(e.scene.get(b.id)!.x).toBe(b.x + 1);
  });

  it("multi-select: moving a rectangle plus an outside element moves both and the children once", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 300, 300);
    const o = place(e, "b", 900, 300);
    e.scene.setSelection([r.id, o.id, b.id]);
    drag(e, [o.x + 10, o.y + 10], [o.x + 60, o.y + 10]);
    expect(e.scene.get(r.id)!.x).toBe(r.x + 50);
    expect(e.scene.get(o.id)!.x).toBe(o.x + 50);
    expect(e.scene.get(b.id)!.x).toBe(b.x + 50);
  });

  it("diagram rectangles carry what is inside them too, as in Whimsical", () => {
    const e = setup("diagram");
    const r = rect(e, [200, 200], [600, 500]);
    e.keyDown(key("n"));
    // top-left of the sticky lands on the click, so click well inside the rectangle
    click(e, 300, 260);
    e.keyDown(key("Escape"));
    const s = all(e).find((x) => x.type === "sticky")!;
    expect(s).toBeDefined();
    e.scene.setSelection([]);
    drag(e, [r.x + 3, r.y + 3], [r.x + 53, r.y + 3]);
    const dx = e.scene.get(r.id)!.x - r.x;
    expect(dx).toBeGreaterThan(0);
    expect(pos(e, s.id)).toEqual({ x: s.x + dx, y: s.y });
  });

  it("sending a rectangle to the front keeps its contents above it", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 300, 300);
    e.scene.setSelection([r.id]);
    e.reorder("front");
    expect(above(e, b, r)).toBe(true);
  });

  it("while dragging an element inside a rectangle, that rectangle is the drop target", () => {
    const e = setup();
    const r = rect(e, [200, 200], [600, 500]);
    const b = place(e, "b", 900, 300);
    e.pointerDown(P(b.x + 10, b.y + 10));
    e.pointerMove(P(600, 310));
    e.pointerMove(P(350, 320));
    expect(e.dropContainerId).toBe(r.id);
    e.pointerMove(P(1000, 320));
    expect(e.dropContainerId).toBeNull();
    e.pointerUp(P(1000, 320));
    expect(e.dropContainerId).toBeNull();
  });
});
