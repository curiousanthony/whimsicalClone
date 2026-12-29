import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { makeConnector, makeShape } from "../src/lib/canvas/elements";
import { reverseConnectors } from "../src/lib/canvas/menu";
import { pointAt, projectOntoPolyline } from "../src/lib/canvas/connectors";
import { shapePath, textBox } from "../src/lib/canvas/shapes";
import {
  applyShapeStyle,
  isShapeTransparent,
  shapeColorHexOf,
  shapeStyleModeOf,
  shapeTintFor,
} from "../src/lib/canvas/style";
import { parseBoard, sceneFromFile, serializeBoard } from "../src/lib/storage/format";
import {
  CONNECTOR_ARROWHEADS,
  SHAPE_KINDS,
  type ConnectorElement,
  type ShapeElement,
} from "../src/lib/canvas/types";

function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  return e;
}

describe("connector swap endpoints, markers, and label positioning", () => {
  it("swaps start and end markers, is undoable, and persists across save/load", () => {
    const e = setup();
    const a = makeShape("rect", { x: 100, y: 200, w: 160, h: 96 }, { text: "Start" });
    const b = makeShape("rect", { x: 460, y: 200, w: 160, h: 96 }, { text: "End" });
    const c = makeConnector(
      { id: a.id, side: "right", x: 263, y: 248 },
      { id: b.id, side: "left", x: 457, y: 248 },
      { arrowStart: "circle", arrowEnd: "diamond", text: "Flow", labelPos: 0.35, labelBg: "solid" },
    );
    e.scene.transact("add", (tx) => {
      tx.add(a);
      tx.add(b);
      tx.add(c);
    });
    e.scene.setSelection([c.id]);

    reverseConnectors(e);
    const swapped = e.scene.get(c.id) as ConnectorElement;
    expect(swapped.start.id).toBe(a.id);
    expect(swapped.end.id).toBe(b.id);
    expect(swapped.arrowStart).toBe("diamond");
    expect(swapped.arrowEnd).toBe("circle");
    expect(swapped.labelPos).toBe(0.35);

    // Undo restores original markers
    e.undo();
    const undone = e.scene.get(c.id) as ConnectorElement;
    expect(undone.arrowStart).toBe("circle");
    expect(undone.arrowEnd).toBe("diamond");

    // Redo re-applies swap and survives board serialization
    e.redo();
    const raw = serializeBoard({ id: "b-test", name: "Test", createdAt: 1, modifiedAt: 2 }, e.scene.data);
    const loaded = sceneFromFile(parseBoard(raw));
    const persisted = loaded.elements[c.id] as ConnectorElement;
    expect(persisted.arrowStart).toBe("diamond");
    expect(persisted.arrowEnd).toBe("circle");
    expect(persisted.labelPos).toBe(0.35);
    expect(persisted.labelBg).toBe("solid");
  });

  it("supports all 8 Whimsical arrowhead types at both ends", () => {
    expect(CONNECTOR_ARROWHEADS).toEqual([
      "zero-or-one",
      "one",
      "zero-or-many",
      "one-or-many",
      "arrow",
      "circle",
      "diamond",
      "fork",
    ]);
    const e = setup();
    const c = makeConnector(
      { id: null, side: null, x: 100, y: 100 },
      { id: null, side: null, x: 400, y: 100 },
    );
    e.scene.transact("add", (tx) => tx.add(c));
    e.scene.setSelection([c.id]);
    for (const kind of CONNECTOR_ARROWHEADS) {
      e.setConnector({ arrowStart: kind, arrowEnd: kind });
      const cur = e.scene.get(c.id) as ConnectorElement;
      expect(cur.arrowStart).toBe(kind);
      expect(cur.arrowEnd).toBe(kind);
    }
  });

  it("computes pointAt and projectOntoPolyline accurately along multi-segment polylines", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(pointAt(pts, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAt(pts, 0.25)).toEqual({ x: 50, y: 0 });
    expect(pointAt(pts, 0.5)).toEqual({ x: 100, y: 0 });
    expect(pointAt(pts, 0.75)).toEqual({ x: 100, y: 50 });
    expect(pointAt(pts, 1)).toEqual({ x: 100, y: 100 });

    expect(projectOntoPolyline(pts, { x: 50, y: 12 })).toBeCloseTo(0.25, 2);
    expect(projectOntoPolyline(pts, { x: 108, y: 75 })).toBeCloseTo(0.875, 2);
  });
});

describe("diagram shape 13-shape picker, style modes, transparent toggle, icon variants, and rotation", () => {
  it("provides all 13 Whimsical shapes including parallelogram and flipped parallelogram", () => {
    expect(SHAPE_KINDS).toHaveLength(13);
    expect(SHAPE_KINDS).toContain("parallelogram");
    expect(SHAPE_KINDS).toContain("parallelogram-flipped");
    const calls: string[] = [];
    const mockPath = {
      moveTo: () => calls.push("M"),
      lineTo: () => calls.push("L"),
      bezierCurveTo: () => calls.push("C"),
      quadraticCurveTo: () => calls.push("Q"),
      closePath: () => calls.push("Z"),
      ellipse: () => calls.push("E"),
      roundRect: () => calls.push("RR"),
      rect: () => calls.push("R"),
    };
    for (const k of SHAPE_KINDS) {
      calls.length = 0;
      shapePath(mockPath, k, { x: 0, y: 0, w: 160, h: 96 }, 2);
      expect(calls.length).toBeGreaterThan(0);
      const tb = textBox(k, { x: 0, y: 0, w: 160, h: 96 });
      expect(tb.w).toBeGreaterThan(0);
      expect(tb.h).toBeGreaterThan(0);
    }
  });

  it("handles Fill / Outline / Dash mutually exclusively with an independent Transparent toggle", () => {
    const blueOutline = applyShapeStyle("#2987D7", "outline", false);
    expect(shapeStyleModeOf(blueOutline)).toBe("outline");
    expect(isShapeTransparent(blueOutline)).toBe(false);
    expect(blueOutline.stroke).toBe("#2987D7");
    expect(blueOutline.fill).toBe(shapeTintFor("#2987D7"));

    const blueDashTrans = applyShapeStyle("#2987D7", "dash", true);
    expect(shapeStyleModeOf(blueDashTrans)).toBe("dash");
    expect(isShapeTransparent(blueDashTrans)).toBe(true);
    expect(blueDashTrans.fill).toBe("transparent");
    expect(blueDashTrans.strokeStyle).toBe("dashed");
    expect(shapeColorHexOf(blueDashTrans)).toBe("#2987D7");

    const blueFill = applyShapeStyle("#2987D7", "fill", false);
    expect(shapeStyleModeOf(blueFill)).toBe("fill");
    expect(isShapeTransparent(blueFill)).toBe(false);
    expect(blueFill.fill).toBe("#2987D7");
    expect(blueFill.strokeStyle).toBe("none");
  });

  it("sets shape icon with variant and rotates 90 degrees around centre", () => {
    const e = setup();
    const s = makeShape("rect", { x: 200, y: 200, w: 192, h: 96 }, { text: "Step" });
    e.scene.transact("add", (tx) => tx.add(s));
    e.scene.setSelection([s.id]);

    e.setShapeIcon("heart", "colour");
    let cur = e.scene.get(s.id) as ShapeElement;
    expect(cur.icon).toBe("heart");
    expect(cur.iconVariant).toBe("colour");

    const cx = cur.x + cur.w / 2;
    const cy = cur.y + cur.h / 2;
    e.rotateSelection();
    cur = e.scene.get(s.id) as ShapeElement;
    expect(cur.rotation).toBe(90);
    expect(cur.w).toBe(96);
    expect(cur.h).toBe(192);
    expect(cur.x + cur.w / 2).toBeCloseTo(cx, 3);
    expect(cur.y + cur.h / 2).toBeCloseTo(cy, 3);

    // 3 more rotations return to 0°
    e.rotateSelection();
    e.rotateSelection();
    e.rotateSelection();
    cur = e.scene.get(s.id) as ShapeElement;
    expect(cur.rotation).toBe(0);
    expect(cur.w).toBe(192);
    expect(cur.h).toBe(96);
  });
});
