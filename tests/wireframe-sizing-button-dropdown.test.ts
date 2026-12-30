import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import type { WireElement } from "../src/lib/canvas/types";
import {
  buttonSizePatch,
  buttonVariantPatch,
  dropdownShowsMenu,
  makeWire,
  wireMinSize,
  wireResizeMode,
  wireSizePatch,
  wireVisualRect,
} from "../src/lib/canvas/wireframe";

const pt = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});

function setup(): Editor {
  const ed = new Editor(new Scene());
  ed.setCamera({ zoom: 1, ox: 0, oy: 0 });
  ed.setMode("wireframe");
  return ed;
}

describe("Wireframe sizing, resize handles, and minimum widths", () => {
  it("matches Whimsical resize modes: horizontal-only, fixed-size, and 2D", () => {
    expect(wireResizeMode(makeWire("input", { x: 0, y: 0, w: 220, h: 40 }))).toBe("horizontal");
    expect(wireResizeMode(makeWire("dropdown", { x: 0, y: 0, w: 220, h: 40 }))).toBe("horizontal");
    expect(wireResizeMode(makeWire("button", { x: 0, y: 0, w: 88, h: 40 }))).toBe("horizontal");
    expect(wireResizeMode(makeWire("checkbox", { x: 0, y: 0, w: 108, h: 26 }))).toBe("horizontal");
    expect(wireResizeMode(makeWire("switch", { x: 0, y: 0, w: 44, h: 24 }))).toBe("none");
    expect(wireResizeMode(makeWire("tag", { x: 0, y: 0, w: 47, h: 30 }))).toBe("none");
    expect(wireResizeMode(makeWire("avatar", { x: 0, y: 0, w: 48, h: 48 }))).toBe("both");
  });

  it("enforces Whimsical minimum sizes (Text input 152x40, Dropdown 90x40) on resize", () => {
    const ed = setup();
    const inp = makeWire("input", { x: 100, y: 100, w: 220, h: 40 });
    const dd = makeWire("dropdown", { x: 100, y: 200, w: 220, h: 40 });
    ed.scene.transact("Add", (tx) => {
      tx.add(inp);
      tx.add(dd);
    });

    // Try squeezing Text input east handle far to the left -> clamps to 152x40
    ed.scene.setSelection([inp.id]);
    expect(ed.handleAt({ x: inp.x + inp.w, y: inp.y + inp.h / 2 })).toBe("e");
    // Corner handle does not exist on horizontal-only input
    expect(ed.handleAt({ x: inp.x + inp.w, y: inp.y + inp.h })).toBeNull();
    ed.pointerDown(pt(inp.x + inp.w, inp.y + inp.h / 2));
    ed.pointerMove(pt(inp.x + 20, inp.y + 10));
    ed.pointerUp(pt(inp.x + 20, inp.y + 10));
    const afterInp = ed.scene.get(inp.id) as WireElement;
    expect(afterInp.w).toBe(152);
    expect(afterInp.h).toBe(40);

    // Try squeezing Dropdown east handle -> clamps to 90x40
    ed.scene.setSelection([dd.id]);
    ed.pointerDown(pt(dd.x + dd.w, dd.y + dd.h / 2));
    ed.pointerMove(pt(dd.x + 10, dd.y + 10));
    ed.pointerUp(pt(dd.x + 10, dd.y + 10));
    const afterDd = ed.scene.get(dd.id) as WireElement;
    expect(afterDd.w).toBe(90);
    expect(afterDd.h).toBe(40);

    // Switch has no resize handles at all
    const sw = makeWire("switch", { x: 400, y: 100, w: 44, h: 24 });
    ed.scene.transact("Add switch", (tx) => tx.add(sw));
    ed.scene.setSelection([sw.id]);
    expect(ed.handleAt({ x: sw.x + sw.w, y: sw.y + sw.h })).toBeNull();
    expect(ed.handleAt({ x: sw.x + sw.w, y: sw.y + sw.h / 2 })).toBeNull();
  });

  it("clamps legacy narrow elements via wireMinSize and wireSizePatch without corrupting data", () => {
    const oldTiny = makeWire("input", { x: 0, y: 0, w: 20, h: 16 });
    expect(wireMinSize(oldTiny)).toEqual({ w: 152, h: 40 });
    const patched = wireSizePatch(oldTiny, "l");
    expect(patched.w).toBe(176);
    expect(patched.h).toBe(48);
  });
});

describe("Button styles (Fill / Outline / Link)", () => {
  it("at size M: Fill and Outline are 40px tall, Link is 24px tall", () => {
    const btn = makeWire("button", { x: 100, y: 100, w: 88, h: 40 });
    const outlinePatch = buttonVariantPatch(btn, "outline");
    expect(outlinePatch.variant).toBe("outline");
    expect(outlinePatch.h).toBe(40);

    const linkPatch = buttonVariantPatch(btn, "text");
    expect(linkPatch.variant).toBe("text");
    expect(linkPatch.h).toBe(24);

    // Resizing a Link button via size menu keeps Link heights
    const linkBtn = { ...btn, ...linkPatch };
    expect(buttonSizePatch(linkBtn, "m").h).toBe(24);
    expect(buttonSizePatch(linkBtn, "l").h).toBe(28);
    expect(buttonSizePatch(linkBtn, "s").h).toBe(20);
  });
});

describe("Dropdown persistent option values", () => {
  it("keeps added options visible on the canvas even when open is false / deselected", () => {
    const dd = makeWire(
      "dropdown",
      { x: 50, y: 50, w: 200, h: 40 },
      {
        text: "Apple",
        dropdownOptions: ["Apple", "Banana", "Cherry"],
        open: false,
      },
    );
    expect(dropdownShowsMenu(dd)).toBe(true);
    expect(wireVisualRect(dd).h).toBeGreaterThan(40);

    // Empty single-row dropdown does not show a menu unless explicitly opened
    const empty = makeWire("dropdown", { x: 50, y: 50, w: 200, h: 40 }, { text: "" });
    expect(dropdownShowsMenu(empty)).toBe(false);
  });

  it("drag-creating wireframe components enforces wireResizeMode and wireMinSize", () => {
    const e = setup();
    e.setMode("wireframe");

    // Drag-creating a Text Input with a tiny 30x20 drag clamps to minWidth 152 and fixed height 40
    e.setTool("wire:input");
    e.pointerDown(pt(200, 200));
    e.pointerMove(pt(230, 220));
    e.pointerUp(pt(230, 220));
    const inp = e.scene.ordered().find((el) => el.type === "wire" && el.kind === "input")!;
    expect(inp.w).toBeGreaterThanOrEqual(152);
    expect(inp.h).toBe(40);

    // Drag-creating a fixed-size Switch with a huge drag keeps default 44x24
    e.stopEditing();
    e.setTool("wire:switch");
    e.pointerDown(pt(400, 200));
    e.pointerMove(pt(580, 310));
    e.pointerUp(pt(580, 310));
    const sw = e.scene.ordered().find((el) => el.type === "wire" && el.kind === "switch")!;
    expect(sw.w).toBe(44);
    expect(sw.h).toBe(24);
  });
});
