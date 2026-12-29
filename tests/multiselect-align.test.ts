import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { makeConnector, makeSection, makeShape } from "../src/lib/canvas/elements";
import { align, arrangeUnitCount, distribute } from "../src/lib/canvas/arrange";
import type { BoardElement, ConnectorElement } from "../src/lib/canvas/types";

const key = (
  k: string,
  o: Partial<{ shiftKey: boolean; altKey: boolean; metaKey: boolean; code: string }> = {},
) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...o,
});

function setup(...els: BoardElement[]) {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  e.scene.transact("seed", (tx) => {
    for (const el of els) tx.add(el);
  });
  return e;
}
const box = (x: number, y: number, w = 120, h = 60) => makeShape("rect", { x, y, w, h });
const get = (e: Editor, id: string) => e.scene.get(id)!;
const xy = (e: Editor, id: string) => [get(e, id).x, get(e, id).y];

describe("multi-selection align and distribute", () => {
  it("aligns to the selection bounds, not to the first selected element, in one undo step", () => {
    const a = box(100, 300),
      b = box(300, 200),
      c = box(500, 260);
    const e = setup(a, b, c);
    e.scene.setSelection([a.id, b.id, c.id]);
    const before = e.scene.historySize;
    align(e, "top");
    expect([a, b, c].map((s) => get(e, s.id).y)).toEqual([200, 200, 200]);
    expect(e.scene.historySize).toBe(before + 1);
    e.scene.undo();
    expect([a, b, c].map((s) => get(e, s.id).y)).toEqual([300, 200, 260]);
  });

  it("centers on the middle of the selection bounds", () => {
    const a = box(100, 100, 100, 40),
      b = box(300, 200, 200, 40),
      c = box(150, 300, 60, 40);
    const e = setup(a, b, c);
    e.scene.setSelection([a.id, b.id, c.id]);
    align(e, "center");
    const centers = [a, b, c].map((s) => get(e, s.id).x + get(e, s.id).w / 2);
    // bounds: left 100, right 500, centre 300
    expect(centers).toEqual([300, 300, 300]);
    align(e, "right");
    expect([a, b, c].map((s) => get(e, s.id).x + get(e, s.id).w)).toEqual([400, 400, 400]);
    align(e, "bottom");
    expect([a, b, c].map((s) => get(e, s.id).y + get(e, s.id).h)).toEqual([340, 340, 340]);
    align(e, "middle");
    const mids = [a, b, c].map((s) => get(e, s.id).y + get(e, s.id).h / 2);
    expect(new Set(mids).size).toBe(1);
  });

  it("distribute keeps the outermost elements fixed and equalises the gaps", () => {
    // Whimsical reference: x centres 444.5, 597.5, 885.5, 1220.5 → 444.5, 702.5, 961.5, 1219.5 (equal widths)
    const xs = [444.5, 597.5, 885.5, 1220.5].map((cx) => cx - 30);
    const els = xs.map((x, i) => box(x, 100 + i * 10, 60, 30));
    const e = setup(...els);
    e.scene.setSelection(els.map((s) => s.id));
    const before = e.scene.historySize;
    distribute(e, "h");
    const centres = els.map((s) => get(e, s.id).x + 30);
    expect(centres[0]).toBeCloseTo(444.5);
    expect(centres[3]).toBeCloseTo(1220.5);
    expect(centres[1]).toBeCloseTo(444.5 + (1220.5 - 444.5) / 3);
    expect(centres[2]).toBeCloseTo(444.5 + (2 * (1220.5 - 444.5)) / 3);
    expect(e.scene.historySize).toBe(before + 1);
    e.scene.undo();
    expect(els.map((s) => get(e, s.id).x + 30)).toEqual([444.5, 597.5, 885.5, 1220.5]);
  });

  it("distribute does nothing with fewer than three objects", () => {
    const a = box(0, 0),
      b = box(400, 50);
    const e = setup(a, b);
    e.scene.setSelection([a.id, b.id]);
    const before = e.scene.historySize;
    distribute(e, "h");
    expect(e.scene.historySize).toBe(before);
  });

  it("a group moves as one object and keeps its internal layout", () => {
    const a = box(100, 100),
      b = box(100, 200),
      c = box(500, 150);
    const e = setup(a, b, c);
    e.scene.setSelection([a.id, b.id]);
    e.group();
    e.scene.setSelection([a.id, b.id, c.id]);
    expect(arrangeUnitCount(e)).toBe(2);
    align(e, "left");
    expect(xy(e, a.id)).toEqual([100, 100]);
    expect(xy(e, b.id)).toEqual([100, 200]);
    expect(get(e, c.id).x).toBe(100);
  });

  it("a single selected group is one object, so align does nothing", () => {
    const a = box(100, 100),
      b = box(300, 200);
    const e = setup(a, b);
    e.scene.setSelection([a.id, b.id]);
    e.group();
    expect(arrangeUnitCount(e)).toBe(1);
    const before = e.scene.historySize;
    align(e, "top");
    expect(e.scene.historySize).toBe(before);
  });

  it("connectors in the selection are not objects and follow their shapes", () => {
    const a = box(100, 100),
      b = box(400, 300),
      c = box(700, 200);
    const end = (el: BoardElement) => ({ id: el.id, side: null, x: el.x, y: el.y });
    const c1 = makeConnector(end(a), end(b));
    const c2 = makeConnector(end(b), end(c));
    const e = setup(a, b, c, c1, c2);
    e.scene.setSelection([a.id, b.id, c1.id, c2.id]);
    expect(arrangeUnitCount(e)).toBe(2);
    align(e, "top");
    expect(get(e, a.id).y).toBe(100);
    expect(get(e, b.id).y).toBe(100);
    const conn = get(e, c1.id) as ConnectorElement;
    // rerouted: both ends now sit on the aligned shapes
    expect(conn.start.id).toBe(a.id);
    expect(conn.points.length).toBeGreaterThan(1);
    e.scene.setSelection([c1.id, c2.id]);
    expect(arrangeUnitCount(e)).toBe(0);
  });

  it("rotated shapes align by their stored visual bounds", () => {
    const a = box(100, 100, 120, 60);
    const r = box(400, 300, 60, 120);
    r.rotation = 90;
    const e = setup(a, r);
    e.scene.setSelection([a.id, r.id]);
    align(e, "left");
    expect(get(e, r.id).x).toBe(100);
    align(e, "bottom");
    expect(get(e, r.id).y + get(e, r.id).h).toBe(get(e, a.id).y + get(e, a.id).h);
  });

  it("a section moves with its contents", () => {
    const sec = makeSection({ x: 50, y: 50, w: 300, h: 200 });
    const inside = box(100, 100, 80, 40);
    const other = box(600, 400);
    const e = setup(sec, inside, other);
    e.scene.setSelection([sec.id, other.id]);
    expect(arrangeUnitCount(e)).toBe(2);
    align(e, "top");
    expect(get(e, sec.id).y).toBe(50);
    expect(get(e, other.id).y).toBe(50);
    align(e, "left");
    expect(get(e, other.id).x).toBe(50);
    expect(get(e, inside.id).x).toBe(100);
  });

  it("locked objects stay put but still define the selection bounds", () => {
    const a = box(100, 100),
      b = box(400, 300);
    a.locked = true;
    const e = setup(a, b);
    e.scene.setSelection([a.id, b.id]);
    align(e, "top");
    expect(get(e, a.id).y).toBe(100);
    expect(get(e, b.id).y).toBe(100);
  });

  it("keyboard: ⌥W aligns top, ⌥A aligns left; ⇧⌥H no longer distributes", () => {
    const a = box(100, 300),
      b = box(300, 200),
      c = box(700, 250);
    const e = setup(a, b, c);
    e.scene.setSelection([a.id, b.id, c.id]);
    e.keyDown(key("w", { altKey: true }));
    expect([a, b, c].map((s) => get(e, s.id).y)).toEqual([200, 200, 200]);
    // macOS reports the Option character in key, the letter in code
    e.keyDown(key("a", { altKey: true, code: "KeyA" }));
    expect([a, b, c].map((s) => get(e, s.id).x)).toEqual([100, 100, 100]);
    const xs = [b, c].map((s) => get(e, s.id).x);
    e.keyDown(key("h", { altKey: true, shiftKey: true }));
    expect([b, c].map((s) => get(e, s.id).x)).toEqual(xs);
  });
});
