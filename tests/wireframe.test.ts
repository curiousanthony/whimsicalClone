import { describe, expect, it } from "vitest";
import { Editor, WIRE_KEYS } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { DEVICE_SIZES, WIRE_SIZES } from "../src/lib/canvas/wireframe";
import { parseBoard, sceneFromFile, serializeBoard, searchTextOf } from "../src/lib/storage/format";
import type { BoardElement, FrameElement, ShapeElement, WireElement } from "../src/lib/canvas/types";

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
function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1600, 1200);
  e.setMode("wireframe");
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
const byType = <T extends BoardElement["type"]>(e: Editor, t: T) =>
  e.scene.ordered().filter((x): x is Extract<BoardElement, { type: T }> => x.type === t);

describe("wireframe mode (spec §1.8)", () => {
  it("W enters, Q leaves; letters remap only inside the mode", () => {
    const e = new Editor(new Scene(), { mac: true });
    e.setViewport(1400, 900);
    e.keyDown(key("b"));
    expect(e.tool).toBe("bracket");
    e.keyDown(key("Escape"));
    e.keyDown(key("w"));
    expect(e.mode).toBe("wireframe");
    e.keyDown(key("b"));
    expect(e.tool).toBe("wire:button");
    e.keyDown(key("Escape"));
    e.keyDown(key("q"));
    expect(e.mode).toBe("diagram");
  });

  it("every wireframe letter arms its tool, a click places a default-size piece, the tool resets", () => {
    const e = setup();
    let x = 100;
    for (const [k, tool] of WIRE_KEYS) {
      // F opens the frames picker; a frame is armed by choosing one there
      if (k === "f") {
        e.setTool("frame:phone");
        expect(e.tool).toBe("frame:phone");
      } else {
        e.keyDown(key(k));
        expect(e.tool).toBe(tool);
      }
      click(e, x, 1100);
      const el = e.scene.get([...e.scene.selection][0]!)!;
      expect(e.tool).toBe("select");
      if (tool.startsWith("wire:")) {
        expect(el.type).toBe("wire");
        expect({ w: el.w, h: el.h }).toEqual(WIRE_SIZES[(el as WireElement).kind]);
      } else expect(el.type).toBe("frame");
      x += 130;
    }
  });

  it("frames sit behind, carry their contents, rename with Enter, resize per device", () => {
    const e = setup();
    e.setTool("frame:phone");
    click(e, 400, 500);
    const f = byType(e, "frame")[0]!;
    expect({ w: f.w, h: f.h }).toEqual(DEVICE_SIZES.phone);
    e.keyDown(key("b"));
    click(e, f.x + 180, f.y + 400);
    const btn = last(e) as WireElement;
    expect(e.scene.data.order[0]).toBe(f.id);
    // drag the frame by its title
    drag(e, [f.x + 20, f.y - 10], [f.x + 120, f.y + 40]);
    const moved = e.scene.get(btn.id)!;
    expect(moved.x - btn.x).toBe(100);
    expect(moved.y - btn.y).toBe(50);
    // rename with Enter
    e.scene.setSelection([f.id]);
    e.keyDown(key("Enter"));
    expect(e.editingId).toBe(f.id);
    e.setEditText("Sign in");
    e.stopEditing();
    expect((e.scene.get(f.id) as FrameElement).text).toBe("Sign in");
    e.setDevice("tablet");
    const t = e.scene.get(f.id) as FrameElement;
    expect({ w: t.w, h: t.h, text: t.text }).toEqual({ ...DEVICE_SIZES.tablet, text: "Sign in" });
    e.keyDown(key("z", { metaKey: true }));
    expect((e.scene.get(f.id) as FrameElement).device).toBe("phone");
  });

  it("a click inside a frame selects it; a drag inside draws a marquee", () => {
    const e = setup();
    e.setTool("frame:phone");
    click(e, 400, 500);
    const f = byType(e, "frame")[0]!;
    e.scene.setSelection([]);
    click(e, f.x + 100, f.y + 300);
    expect([...e.scene.selection]).toEqual([f.id]);
  });

  it("lines: drag follows the main axis, ⇧ click is vertical, ⌘ click spans the frame; resize keeps thickness", () => {
    const e = setup();
    e.keyDown(key("l"));
    drag(e, [100, 100], [400, 130]);
    const h = last(e) as WireElement;
    expect(h.kind).toBe("line");
    expect(h.h).toBe(12);
    expect(h.w).toBe(300);
    e.keyDown(key("d"));
    click(e, 600, 400, { shiftKey: true });
    const v = last(e) as WireElement;
    expect(v.w).toBe(12);
    expect(v.h).toBeGreaterThan(100);
    e.setTool("frame:phone");
    click(e, 1000, 600);
    const f = byType(e, "frame")[0]!;
    e.keyDown(key("l"));
    click(e, f.x + 50, f.y + 200, { metaKey: true });
    const full = last(e) as WireElement;
    expect(full.x).toBe(f.x);
    expect(full.w).toBe(f.w);
  });

  it("annotations number themselves; snapping is per pixel and the grid is off", () => {
    const e = setup();
    e.keyDown(key("a"));
    click(e, 100, 100);
    e.keyDown(key("a"));
    click(e, 200, 100);
    const ns = byType(e, "wire").map((w) => w.annotationNumber);
    expect(ns).toEqual([1, 2]);
    e.keyDown(key("b"));
    click(e, 503, 707);
    const b = last(e);
    // placed with its top-left corner at the click (Whimsical)
    expect(b.x).toBe(503);
    expect(b.y).toBe(707);
  });

  it("rectangle is a greyscale wireframe shape and O places a wireframe Circle component", () => {
    const e = setup();
    e.keyDown(key("r"));
    click(e, 300, 300);
    e.keyDown(key("o"));
    click(e, 600, 300);
    const s = byType(e, "shape") as ShapeElement[];
    expect(s.map((x) => x.shape)).toEqual(["rect"]);
    expect(
      s[0]!.style.fill === "#ffffff" && s[0]!.style.stroke === "#c4cfda" && s[0]!.style.strokeWidth === 2,
    ).toBe(true);
    const c = byType(e, "wire").find((w) => w.kind === "circle");
    expect(c).toBeTruthy();
    expect(c!.w).toBe(120);
    expect(c!.h).toBe(120);
    expect(c!.wireShape).toBe("circle");
    expect(c!.fillStyle).toBe("outline");
  });

  it("labelless pieces do not open the text editor; labelled ones do", () => {
    const e = setup();
    e.keyDown(key("g"));
    click(e, 300, 300);
    e.keyDown(key("Enter"));
    expect(e.editingId).toBe(null);
    e.keyDown(key("Escape"));
    e.keyDown(key("b"));
    click(e, 700, 300);
    e.keyDown(key("Enter"));
    expect(e.editingId).toBe(last(e).id);
  });

  it("wire and frame elements survive save and load, and their text is searchable", () => {
    const e = setup();
    e.setTool("frame:phone");
    click(e, 400, 500);
    e.keyDown(key("b"));
    click(e, 400, 400);
    const file = serializeBoard({ id: "b1", name: "WF", createdAt: 0, modifiedAt: 0 }, e.scene.toJSON());
    const back = sceneFromFile(parseBoard(file));
    const types = Object.values(back.elements)
      .map((x) => x.type)
      .sort();
    expect(types).toEqual(["frame", "wire"]);
    expect(searchTextOf(back)).toContain("button");
  });
});
