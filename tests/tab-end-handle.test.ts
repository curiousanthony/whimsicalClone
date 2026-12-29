import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import type { WireElement } from "../src/lib/canvas/types";
import { makeWire, tabEndHandlePoint, tabNamesOf, WIRE_SIZES } from "../src/lib/canvas/wireframe";

const kinds = ["tabs", "tabs-mobile", "tabs-vertical"] as const;
const P = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});

function setup(kind: (typeof kinds)[number], zoom = 1) {
  const e = new Editor();
  e.setViewport(1600, 1200);
  e.setMode("wireframe");
  const el = makeWire(kind, { x: 100, y: 100, ...WIRE_SIZES[kind] });
  e.scene.transact("Add tabs", (tx) => tx.add(el));
  e.scene.setSelection([el.id]);
  e.setCamera({ zoom, ox: 200 - 100 * zoom, oy: 200 - 100 * zoom });
  const get = () => e.scene.get(el.id) as WireElement;
  const screen = (x: number, y: number) => ({
    x: x * e.camera.zoom + e.camera.ox,
    y: y * e.camera.zoom + e.camera.oy,
  });
  const rect = () => {
    const t = get();
    return { ...screen(t.x, t.y), w: t.w * zoom, h: t.h * zoom };
  };
  const end = () => tabEndHandlePoint(get(), rect());
  const click = (p: { x: number; y: number }) => {
    e.pointerDown(P(p.x, p.y));
    e.pointerUp(P(p.x, p.y));
  };
  return { e, el, get, end, rect, click };
}

describe("tab end handle", () => {
  for (const kind of kinds) {
    for (const zoom of [0.25, 0.5, 1, 2]) {
      it(kind + " at " + zoom * 100 + "%: appends and edits one tab in one undo step", () => {
        const { e, el, get, end, click } = setup(kind, zoom);
        expect(e.tabEndHandleAt(end())).toBeNull();

        e.startEditing(el.id, { tab: 0 });
        e.setEditText("Home");
        const h = end();
        const near = kind === "tabs-vertical" ? { x: h.x, y: h.y + 14 } : { x: h.x + 14, y: h.y };
        expect(e.tabEndHandleAt(near)).toEqual({ id: el.id, tab: 0 });
        e.pointerMove(P(near.x, near.y));
        expect(e.cursor).toBe("pointer");
        click(near);
        expect(tabNamesOf(get())).toEqual(["Home", ""]);
        expect(e.editingId).toBe(el.id);
        expect(e.editPart).toEqual({ tab: 1 });
        e.setEditText("Search");
        e.stopEditing();

        e.undo();
        expect(tabNamesOf(get())).toEqual(["Home"]);
        e.redo();
        expect(tabNamesOf(get())).toEqual(["Home", "Search"]);

        // Even when editing the first tab, the end handle appends.
        e.startEditing(el.id, { tab: 0 });
        click(end());
        expect(tabNamesOf(get())).toEqual(["Home", "Search", ""]);
        expect(e.editPart).toEqual({ tab: 2 });
        e.stopEditing();
        expect(e.tabEndHandleAt(end())).toBeNull();
      });
    }

    it(kind + ": leaves side resize handles alone and hides at the tab limit", () => {
      const { e, el, get, end, rect, click } = setup(kind);
      const r = rect();
      const corners = [
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h },
      ];
      e.startEditing(el.id, { tab: 0 });
      for (const c of corners) expect(e.tabEndHandleAt(c)).toBeNull();
      e.stopEditing();

      const c = { x: r.x + r.w, y: r.y + r.h / 2 };
      e.pointerDown(P(c.x, c.y));
      expect(e.interactionKind).toBe("resize");
      e.pointerMove(P(c.x + 30, c.y + 20));
      e.pointerUp(P(c.x + 30, c.y + 20));
      expect(get().w).toBeGreaterThan(el.w);
      expect(tabNamesOf(get())).toEqual(["Tab"]);

      e.startEditing(el.id, { tab: 0 });
      while (tabNamesOf(get()).length < 8) click(end());
      expect(tabNamesOf(get())).toHaveLength(8);
      expect(e.tabEndHandleAt(end())).toBeNull();
      e.stopEditing();

      e.scene.transact("Lock", (tx) => tx.update(el.id, { locked: true }));
      e.startEditing(el.id, { tab: 0 });
      expect(e.tabEndHandleAt(end())).toBeNull();
    });

    it(kind + ": Enter inserts after the current tab, including its text, as one undo step", () => {
      const { e, el, get } = setup(kind);
      e.startEditing(el.id, { tab: 0 });
      const enter = { key: "Enter", shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };
      e.editKey(enter);
      e.setEditText("New");
      e.stopEditing();
      expect(tabNamesOf(get())).toEqual(["Tab", "New"]);
      e.undo();
      expect(tabNamesOf(get())).toEqual(["Tab"]);
    });

    it(kind + ": dragging adds one empty tab immediately and placement starts editing", () => {
      const { e, el, get, end, rect } = setup(kind);
      const r = rect();
      expect(e.dotAt({ x: r.x + r.w, y: r.y + r.h / 2 })).toBeNull();
      expect(e.triggerHost).not.toBe(el.id);

      e.startEditing(el.id, { tab: 0 });
      const h = end();
      const out = (d: number) => (kind === "tabs-vertical" ? P(h.x, h.y + d) : P(h.x + d, h.y));
      e.pointerDown(out(0));
      e.pointerMove(out(20));
      expect(tabNamesOf(get())).toEqual(["Tab", ""]);
      expect(get().tabItems![1]!.icon).toBeUndefined();
      e.pointerMove(out(100));
      e.pointerMove(out(200));
      e.pointerUp(out(200));
      expect(tabNamesOf(get())).toEqual(["Tab", ""]);
      expect(e.editingId).toBe(el.id);
      expect(e.editPart).toEqual({ tab: 1 });
      expect(get().w).toBeGreaterThan(el.w - 1);
      e.stopEditing();
      e.undo();
      expect(tabNamesOf(get())).toEqual(["Tab"]);

      // Enter inserts after the current tab, before the remaining ones.
      e.redo();
      e.startEditing(el.id, { tab: 0 });
      e.setEditText("First");
      e.editKey({ key: "Enter", shiftKey: false, metaKey: false, ctrlKey: false, altKey: false });
      e.setEditText("Middle");
      e.stopEditing();
      expect(tabNamesOf(get())).toEqual(["First", "Middle", ""]);

      e.setTool("wire:" + kind);
      e.pointerDown(P(1000, 900));
      e.pointerUp(P(1000, 900));
      const placed = e.scene.ordered().at(-1)!;
      expect(placed.id).not.toBe(el.id);
      expect(e.editingId).toBe(placed.id);
      expect(e.editPart).toEqual({ tab: 0 });
    });
  }
});
