import { describe, expect, it } from "vitest";
import { Editor, DIAGRAM_SHAPE_KEYS, cloneElements } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { worldToScreen } from "../src/lib/canvas/camera";
import { routeConnector, simplify } from "../src/lib/canvas/connectors";
import { snapToObjects } from "../src/lib/canvas/snapping";
import { wrapText } from "../src/lib/canvas/text";
import { makeShape, normalizeElement } from "../src/lib/canvas/elements";
import { parseBoard, sceneFromFile, serializeBoard, searchTextOf } from "../src/lib/storage/format";
import type { BoardElement, ConnectorElement, ShapeElement } from "../src/lib/canvas/types";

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
function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  return e;
}
function click(e: Editor, x: number, y: number, o = {}) {
  e.pointerDown(P(x, y, o));
  e.pointerUp(P(x, y, o));
}
function drag(e: Editor, from: [number, number], to: [number, number], o = {}) {
  e.pointerDown(P(...from, o));
  e.pointerMove(P((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, o));
  e.pointerMove(P(...to, o));
  e.pointerUp(P(...to, o));
}
const last = (e: Editor) => e.scene.get(e.scene.data.order[e.scene.data.order.length - 1]!)!;
const shapes = (e: Editor) => e.scene.ordered().filter((x): x is ShapeElement => x.type === "shape");
const connectors = (e: Editor) =>
  e.scene.ordered().filter((x): x is ConnectorElement => x.type === "connector");

describe("diagram shortcuts (spec §1.4, §1.6)", () => {
  it("every shape letter arms its shape and a click places it, then the tool resets", () => {
    const e = setup();
    let x = 100;
    for (const [k, kind] of [["r", "rect"], ...DIAGRAM_SHAPE_KEYS] as [string, string][]) {
      e.keyDown(key(k));
      expect(e.tool).toBe(kind);
      click(e, x, 300);
      const el = last(e) as ShapeElement;
      expect(el.type).toBe("shape");
      expect(el.shape).toBe(kind);
      expect(e.tool).toBe("select");
      expect([...e.scene.selection]).toEqual([el.id]);
      x += 220;
      e.escape();
    }
  });

  it("H enters drawing mode; hexagon is S then H", () => {
    const e = setup();
    e.keyDown(key("s"));
    expect(e.tool).toBe("shapes");
    e.keyDown(key("h"));
    expect(e.tool).toBe("hexagon");
    expect(e.mode).toBe("diagram");
    e.escape();
    e.keyDown(key("h"));
    expect(e.mode).toBe("drawing");
  });

  it("N sticky, T text, . section, C and L connector, / all tools", () => {
    const e = setup();
    e.keyDown(key("n"));
    expect(e.tool).toBe("sticky");
    click(e, 200, 200);
    expect(last(e).type).toBe("sticky");
    expect(e.editingId).toBe(last(e).id); // sticky opens for typing
    e.escape();
    e.keyDown(key("t"));
    click(e, 500, 200);
    expect(e.editingId).not.toBeNull();
    e.setEditText("Hello");
    e.escape();
    expect(last(e)).toMatchObject({ type: "text", text: "Hello" });
    e.keyDown(key("."));
    expect(e.tool).toBe("section");
    drag(e, [100, 400], [700, 800]);
    const sec = e.scene.get(e.scene.data.order[0]!)!;
    expect(sec.type).toBe("section"); // sections go behind everything
    e.keyDown(key("c"));
    expect(e.tool).toBe("connector");
    e.escape();
    e.keyDown(key("l"));
    expect(e.tool).toBe("connector");
    e.escape();
    e.keyDown(key("/"));
    expect(e.tool).toBe("all");
  });

  it("an empty text block is removed when editing ends; text edit is one undo step", () => {
    const e = setup();
    e.keyDown(key("t"));
    click(e, 300, 300);
    e.escape();
    expect(e.scene.size).toBe(0);
    e.keyDown(key("r"));
    click(e, 300, 300);
    const id = last(e).id;
    e.keyDown(key("Enter"));
    expect(e.editingId).toBe(id);
    e.setEditText("A");
    e.setEditText("AB");
    e.stopEditing();
    expect((e.scene.get(id) as ShapeElement).text).toBe("AB");
    e.undo();
    expect((e.scene.get(id) as ShapeElement).text).toBe("");
  });
});

describe("connectors", () => {
  function twoShapes() {
    const e = setup();
    e.keyDown(key("r"));
    click(e, 200, 300);
    const a = last(e);
    e.keyDown(key("r"));
    click(e, 600, 300);
    const b = last(e);
    return { e, a, b };
  }

  it("connector tool drags from one shape to another and attaches both ends", () => {
    const { e, a, b } = twoShapes();
    e.keyDown(key("c"));
    drag(e, [200, 300], [600, 300]);
    const c = connectors(e)[0]!;
    expect(c.start.id).toBe(a.id);
    expect(c.end.id).toBe(b.id);
    expect(c.points.length).toBeGreaterThanOrEqual(2);
    expect(e.tool).toBe("select");
  });

  it("connectors follow shapes when moved, and undo puts both back", () => {
    const { e, a, b } = twoShapes();
    e.keyDown(key("c"));
    drag(e, [200, 300], [600, 300]);
    const c0 = connectors(e)[0]!;
    const end0 = { ...c0.points[c0.points.length - 1]! };
    e.escape();
    const sb = worldToScreen(e.camera, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
    drag(e, [sb.x, sb.y], [sb.x + 60, sb.y + 240]);
    const c1 = connectors(e)[0]!;
    const end1 = c1.points[c1.points.length - 1]!;
    expect(end1.y).toBeGreaterThan(end0.y + 100);
    e.undo();
    expect(connectors(e)[0]!.points[connectors(e)[0]!.points.length - 1]).toEqual(end0);
    void a;
  });

  it("connectors survive save and reload (attached ends included)", () => {
    const { e, a, b } = twoShapes();
    e.keyDown(key("c"));
    drag(e, [200, 300], [600, 300]);
    const text = serializeBoard({ id: "b1", name: "x", createdAt: 0, modifiedAt: 0 }, e.scene.toJSON());
    const scene = new Scene(sceneFromFile(parseBoard(text)));
    const c = scene.ordered().find((x) => x.type === "connector") as ConnectorElement;
    expect(c.start.id).toBe(a.id);
    expect(c.end.id).toBe(b.id);
    // and keeps following after reload
    scene.transact("move", (tx) => tx.update(b.id, { y: b.y + 300 }));
    const c2 = scene.get(c.id) as ConnectorElement;
    expect(c2.end.y).toBeGreaterThan(c.end.y + 200);
  });

  it("deleting a shape deletes its connectors; copying a shape pair copies the connector between them", () => {
    const { e, a, b } = twoShapes();
    e.keyDown(key("c"));
    drag(e, [200, 300], [600, 300]);
    const clones = cloneElements(e.scene.ordered(), 0, 500);
    const cc = clones.find((x) => x.type === "connector") as ConnectorElement;
    expect(cc.start.id).toBe(clones[0]!.id);
    expect(cc.end.id).toBe(clones[1]!.id);
    e.scene.setSelection([a.id]);
    e.deleteSelection();
    expect(connectors(e)).toHaveLength(0);
    expect(e.scene.get(b.id)).toBeTruthy();
  });

  it("dropping an end on empty canvas leaves a free end; dragging it onto a shape re-attaches", () => {
    const { e, b } = twoShapes();
    e.keyDown(key("c"));
    drag(e, [200, 300], [400, 600]);
    const c = connectors(e)[0]!;
    expect(c.end.id).toBeNull();
    const end = worldToScreen(e.camera, c.end);
    drag(e, [end.x, end.y], [600, 300]);
    expect((e.scene.get(c.id) as ConnectorElement).end.id).toBe(b.id);
  });

  it("elbow routes are orthogonal and simplified", () => {
    const els: Record<string, BoardElement> = {
      a: makeShape("rect", { x: 0, y: 0, w: 100, h: 60 }, { id: "a" }),
      b: makeShape("rect", { x: 300, y: 200, w: 100, h: 60 }, { id: "b" }),
    };
    const pts = routeConnector(
      {
        start: { id: "a", side: null, x: 0, y: 0 },
        end: { id: "b", side: null, x: 0, y: 0 },
        routing: "elbow",
      },
      els,
    );
    for (let i = 1; i < pts.length; i++)
      expect(pts[i]!.x === pts[i - 1]!.x || pts[i]!.y === pts[i - 1]!.y).toBe(true);
    expect(simplify(pts)).toEqual(pts);
  });
});

describe("quick add and layout help", () => {
  it("⌥ + arrow adds a connected copy on that side and selects it", () => {
    const e = setup();
    e.keyDown(key("d"));
    click(e, 300, 300);
    e.escape(); // leave the text the new shape opened
    const a = last(e) as ShapeElement;
    e.keyDown(key("ArrowRight", { altKey: true }));
    const b = shapes(e).find((s) => s.id !== a.id)!;
    expect(b.shape).toBe("diamond");
    expect(b.x).toBe(a.x + a.w + 72);
    expect(b.y).toBe(a.y);
    expect(connectors(e)[0]).toMatchObject({ start: { id: a.id }, end: { id: b.id } });
    expect([...e.scene.selection]).toEqual([b.id]);
    // the slot is taken: next quick add from A to the right steps aside
    e.scene.setSelection([a.id]);
    e.keyDown(key("ArrowRight", { altKey: true }));
    const c = shapes(e)[2]!;
    expect(c.y).not.toBe(a.y);
  });

  it("A 30-shape flowchart can be built from the keyboard plus clicks", () => {
    const e = setup();
    e.keyDown(key("u"));
    click(e, 100, 100);
    e.escape();
    for (let i = 1; i < 30; i++) {
      const dir = i % 6 === 0 ? "ArrowDown" : Math.floor(i / 6) % 2 === 0 ? "ArrowRight" : "ArrowLeft";
      e.keyDown(key(dir, { altKey: true }));
      e.keyDown(key("Enter"));
      e.setEditText("Step " + i);
      e.escape();
    }
    expect(shapes(e)).toHaveLength(30);
    expect(connectors(e)).toHaveLength(29);
    expect(connectors(e).every((c) => c.start.id && c.end.id)).toBe(true);
    expect(searchTextOf(e.scene.toJSON())).toContain("step 29");
  });

  it("object snapping aligns edges and centres and reports guides", () => {
    const r = snapToObjects({ x: 103, y: 400, w: 100, h: 50 }, [{ x: 100, y: 0, w: 100, h: 50 }], 6);
    expect(r.dx).toBe(-3);
    expect(r.guides[0]).toMatchObject({ axis: "x", at: 100 });
    const none = snapToObjects({ x: 120, y: 400, w: 100, h: 50 }, [{ x: 0, y: 0, w: 50, h: 50 }], 6);
    expect(none.guides).toHaveLength(0);
  });

  it("moving a shape near another snaps to it (⌘ keeps grid only)", () => {
    const e = setup();
    e.keyDown(key("r"));
    click(e, 300, 200);
    const a = last(e);
    e.keyDown(key("r"));
    click(e, 700, 500);
    const b = last(e);
    e.escape();
    const sb = worldToScreen(e.camera, { x: b.x + 10, y: b.y + 10 });
    const target = worldToScreen(e.camera, { x: a.x + 10 + 4, y: b.y + 10 });
    e.pointerDown(P(sb.x, sb.y));
    e.pointerMove(P(target.x, target.y));
    expect(e.guides.some((g) => g.axis === "x")).toBe(true);
    e.pointerUp(P(target.x, target.y));
    expect(e.scene.get(b.id)!.x).toBe(a.x);
    expect(e.guides).toHaveLength(0);
  });

  it("moving a section moves what is inside it", () => {
    const e = setup();
    e.keyDown(key("."));
    drag(e, [100, 100], [700, 600]);
    const sec = e.scene.get(e.scene.data.order[0]!)!;
    e.keyDown(key("r"));
    click(e, 350, 350);
    const inside = last(e);
    e.escape();
    const t = worldToScreen(e.camera, { x: sec.x + 40, y: sec.y + 12 });
    drag(e, [t.x, t.y], [t.x + 120, t.y + 120]);
    expect(e.scene.get(inside.id)!.x).toBe(inside.x + 120);
  });
});

describe("text and files", () => {
  it("wraps words and breaks long words", () => {
    const f = { size: 10, bold: false, align: "left" as const };
    expect(wrapText("aa bb cc", 30, f).length).toBeGreaterThan(1);
    expect(wrapText("x".repeat(40), 50, f).every((l) => l.length > 0)).toBe(true);
  });

  it("boards saved by Phase 2/3 (type rect) open as rectangle shapes", () => {
    const legacy = {
      id: "r1",
      type: "rect",
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      rotation: 0,
      groupIds: [],
      locked: false,
      radius: 4,
      text: "Hi",
      style: { fill: "#fff", stroke: "#000", strokeStyle: "solid", strokeWidth: 1, opacity: 1 },
    };
    const el = normalizeElement(legacy as unknown as BoardElement) as ShapeElement;
    expect(el).toMatchObject({ type: "shape", shape: "rect", text: "Hi" });
    const scene = new Scene({ elements: { r1: legacy as unknown as BoardElement }, order: ["r1"] });
    expect(scene.get("r1")!.type).toBe("shape");
  });
});
