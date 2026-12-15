import { describe, expect, it } from "vitest";
import { Scene } from "../src/lib/canvas/scene";
import { makeRect } from "../src/lib/canvas/editor";

const r = (x = 0, y = 0) => makeRect({ x, y, w: 100, h: 50 });

describe("Scene model", () => {
  it("adds, updates and removes elements, keeping paint order", () => {
    const s = new Scene();
    const a = r(),
      b = r(10);
    s.transact("add", (tx) => {
      tx.add(a);
      tx.add(b);
    });
    expect(s.data.order).toEqual([a.id, b.id]);
    s.transact("move", (tx) => tx.update(a.id, { x: 50 }));
    expect(s.get(a.id)!.x).toBe(50);
    expect(a.x).toBe(0); // never mutated in place
    s.transact("del", (tx) => tx.remove(a.id));
    expect(s.get(a.id)).toBeUndefined();
    expect(s.data.order).toEqual([b.id]);
  });

  it("serialises to plain JSON and back", () => {
    const s = new Scene();
    const a = r();
    s.transact("add", (tx) => tx.add(a));
    const json = JSON.parse(JSON.stringify(s.toJSON()));
    const s2 = new Scene(json);
    expect(s2.get(a.id)).toEqual(a);
    expect(s2.data.order).toEqual([a.id]);
  });

  it("repairs dangling ids in the order on load", () => {
    const a = r();
    const s = new Scene({ elements: { [a.id]: a }, order: ["ghost"] });
    expect(s.data.order).toEqual([a.id]);
  });

  it("skips no-op transactions in history", () => {
    const s = new Scene();
    const a = r();
    s.transact("add", (tx) => tx.add(a));
    expect(s.transact("noop", (tx) => tx.update(a.id, { x: 0 }))).toBeNull();
    expect(s.historySize).toBe(1);
  });

  it("refuses overlapping transactions", () => {
    const s = new Scene();
    s.begin("one");
    expect(() => s.begin("two")).toThrow();
  });
});

describe("Undo / redo", () => {
  it("undoes and redoes add, update, remove and reorder", () => {
    const s = new Scene();
    const a = r(),
      b = r(200);
    s.transact("add", (tx) => (tx.add(a), tx.add(b)), [a.id]);
    s.transact("move", (tx) => tx.update(a.id, { x: 30, y: 40 }));
    s.transact("order", (tx) => tx.setOrder([b.id, a.id]));
    s.transact("del", (tx) => tx.remove(b.id));
    expect(s.size).toBe(1);

    s.undo();
    expect(s.size).toBe(2);
    expect(s.data.order).toEqual([b.id, a.id]);
    s.undo();
    expect(s.data.order).toEqual([a.id, b.id]);
    s.undo();
    expect(s.get(a.id)!.x).toBe(0);
    s.undo();
    expect(s.size).toBe(0);
    expect(s.canUndo).toBe(false);

    s.redo();
    expect(s.size).toBe(2);
    expect([...s.selection]).toEqual([a.id]);
    s.redo();
    s.redo();
    s.redo();
    expect(s.get(a.id)!.x).toBe(30);
    expect(s.get(b.id)).toBeUndefined();
    expect(s.canRedo).toBe(false);
  });

  it("a new change clears the redo stack", () => {
    const s = new Scene();
    const a = r();
    s.transact("add", (tx) => tx.add(a));
    s.transact("x", (tx) => tx.update(a.id, { x: 5 }));
    s.undo();
    expect(s.canRedo).toBe(true);
    s.transact("y", (tx) => tx.update(a.id, { y: 5 }));
    expect(s.canRedo).toBe(false);
  });

  it("cancelling a gesture restores everything without a history entry", () => {
    const s = new Scene();
    const a = r();
    s.transact("add", (tx) => tx.add(a), [a.id]);
    const tx = s.begin("drag");
    tx.update(a.id, { x: 99 });
    tx.add(r(500));
    tx.cancel();
    expect(s.get(a.id)!.x).toBe(0);
    expect(s.size).toBe(1);
    expect(s.historySize).toBe(1);
    expect([...s.selection]).toEqual([a.id]);
  });

  it("restores selection with each step", () => {
    const s = new Scene();
    const a = r();
    s.transact("add", (tx) => tx.add(a), [a.id]);
    s.transact("del", (tx) => tx.remove(a.id), []);
    s.undo();
    expect([...s.selection]).toEqual([a.id]);
  });

  it("bumps the revision on every content change", () => {
    const s = new Scene();
    const r0 = s.revision;
    s.transact("add", (tx) => tx.add(r()));
    expect(s.revision).toBeGreaterThan(r0);
    const r1 = s.revision;
    s.undo();
    expect(s.revision).toBeGreaterThan(r1);
  });
});
