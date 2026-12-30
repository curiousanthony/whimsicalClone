import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { generateLoremLayout, visibleLoremText } from "../src/lib/canvas/lorem";
import { PANELS } from "../src/lib/canvas/toolbar";
import type { TextElement, WireElement } from "../src/lib/canvas/types";
import {
  starsHandlePos,
  starsRatingOf,
  tagBoundsForText,
  tooltipArrowHandlePos,
  tooltipArrowSideOf,
  tooltipBoundsForText,
  wireSizePatch,
} from "../src/lib/canvas/wireframe";
import { parseBoard, sceneFromFile, serializeBoard } from "../src/lib/storage/format";

const key = (k: string, extra: Partial<Parameters<Editor["keyDown"]>[0]> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...extra,
});

function setup() {
  const e = new Editor();
  e.setViewport(1200, 800);
  e.setMode("wireframe");
  return e;
}

function click(e: Editor, x: number, y: number) {
  e.pointerDown({ x, y, button: 0, shiftKey: false, altKey: false, metaKey: false, ctrlKey: false });
  e.pointerUp({ x, y, button: 0, shiftKey: false, altKey: false, metaKey: false, ctrlKey: false });
}

function dblClick(e: Editor, x: number, y: number) {
  e.doubleClick({ x, y, button: 0, shiftKey: false, altKey: false, metaKey: false, ctrlKey: false });
}

function lastWire(e: Editor): WireElement {
  const wires = Object.values(e.scene.data.elements).filter((el): el is WireElement => el.type === "wire");
  return wires[wires.length - 1]!;
}

describe("Missing Whimsical wireframe components", () => {
  it("lists all 29 Whimsical wireframe components in exact order", () => {
    const labels = PANELS.components!.items.map((i) => i.label);
    expect(labels).toEqual([
      "Rectangle",
      "Button",
      "Link",
      "Line",
      "Annotation",
      "Cross",
      "Image",
      "Text input",
      "Avatar",
      "Circle",
      "Checkbox",
      "Radio button",
      "Dropdown",
      "Tabs",
      "Tabs, mobile",
      "Tabs, vertical",
      "Textarea",
      "Text, lorem",
      "Text, block",
      "Slider",
      "Progress bar",
      "Overlay",
      "Table",
      "Switch",
      "Tooltip",
      "Stars",
      "Video",
      "Map",
      "Tag",
    ]);
  });

  it("Text, lorem and Text, block default to 300x100, reflow on resize, regenerate on Enter, and convert to editable text", () => {
    const e = setup();
    e.setTool("wire:lorem");
    click(e, 400, 300);
    const el = lastWire(e);
    expect(el.kind).toBe("lorem");
    expect(el.w).toBe(300);
    expect(el.h).toBe(100);
    expect(el.font.size).toBe(18);
    expect(e.editingId).toBe(null);

    // Double-click does not open text editing
    dblClick(e, el.x + 50, el.y + 50);
    expect(e.editingId).toBe(null);

    // Enter regenerates content (changes seed)
    const seedBefore = el.seed;
    e.keyDown(key("Enter"));
    const afterEnter = e.scene.get(el.id) as WireElement;
    expect(afterEnter.seed).not.toBe(seedBefore);

    // Resizing taller adds lines & paragraphs; resizing smaller reduces lines
    const small = generateLoremLayout(199, 80, afterEnter.font, afterEnter.seed ?? 1);
    const large = generateLoremLayout(550, 220, afterEnter.font, afterEnter.seed ?? 1);
    expect(large.lines.length).toBeGreaterThan(small.lines.length);
    expect(large.lines).toContain("");

    // Switch to block preserves dimensions, seed, font & style
    e.updateSelected("Bold", () => ({
      font: { ...afterEnter.font, bold: true, italic: true, align: "center" },
    }));
    e.updateSelected("Switch to Blocks", () => ({ kind: "block" }));
    const asBlock = e.scene.get(el.id) as WireElement;
    expect(asBlock.kind).toBe("block");
    expect(asBlock.w).toBe(300);
    expect(asBlock.h).toBe(100);
    expect(asBlock.font.bold).toBe(true);
    expect(asBlock.font.italic).toBe(true);
    expect(asBlock.font.align).toBe("center");

    // Convert To Text replaces with normal editable TextElement and undoes in one step
    const expectedText = visibleLoremText(asBlock);
    e.convertLoremToText(asBlock.id);
    const convertedId = [...e.scene.selection][0]!;
    const converted = e.scene.get(convertedId) as TextElement;
    expect(converted.type).toBe("text");
    expect(converted.text).toBe(expectedText);
    expect(converted.font.bold).toBe(true);
    expect(converted.font.italic).toBe(true);

    e.undo();
    const restored = e.scene.get(el.id) as WireElement;
    expect(restored.kind).toBe("block");
  });

  it("Convert To Text keeps the Markdown note attached to the component", () => {
    const e = setup();
    e.setTool("wire:lorem");
    click(e, 400, 300);
    const el = lastWire(e);
    e.scene.transact("Add note", (tx) =>
      tx.update(el.id, { note: { markdown: "# Keep me", pinned: false } }),
    );
    e.convertLoremToText(el.id);
    const converted = e.scene.get(el.id) as TextElement;
    expect(converted.type).toBe("text");
    expect(converted.note?.markdown).toBe("# Keep me");
    e.undo();
    expect((e.scene.get(el.id) as WireElement).note?.markdown).toBe("# Keep me");
  });

  it("Circle (O) defaults to 120x120 outline circle and does not open text editor", () => {
    const e = setup();
    e.keyDown(key("o"));
    click(e, 300, 300);
    const c = lastWire(e);
    expect(c.kind).toBe("circle");
    expect(c.w).toBe(120);
    expect(c.h).toBe(120);
    expect(c.wireShape).toBe("circle");
    expect(c.fillStyle).toBe("outline");
    dblClick(e, c.x + 60, c.y + 60);
    expect(e.editingId).toBe(null);
  });

  it("Cross (S then C) defaults to 192x96 red diagonals and only hits near its lines", () => {
    const e = setup();
    e.keyDown(key("s"));
    e.keyDown(key("c"));
    expect(e.tool).toBe("wire:cross");
    click(e, 400, 300);
    const cr = lastWire(e);
    expect(cr.kind).toBe("cross");
    expect(cr.w).toBe(192);
    expect(cr.h).toBe(96);
    expect(cr.style.stroke).toBe("#e5484d");

    // Empty interior away from diagonals should NOT hit
    expect(e.hitTest({ x: cr.x + cr.w / 2, y: cr.y + 12 })).toBe(null);
    // Center intersection SHOULD hit
    expect(e.hitTest({ x: cr.x + cr.w / 2, y: cr.y + cr.h / 2 })?.id).toBe(cr.id);
    // Double-click intersection does not edit
    dblClick(e, cr.x + cr.w / 2, cr.y + cr.h / 2);
    expect(e.editingId).toBe(null);
  });

  it("Overlay, Video, and Map have Whimsical defaults and do not open text editor", () => {
    const e = setup();
    e.setTool("wire:overlay");
    click(e, 200, 200);
    const ov = lastWire(e);
    expect(ov.w).toBe(240);
    expect(ov.h).toBe(168);

    e.setTool("wire:video");
    click(e, 500, 300);
    const vid = lastWire(e);
    expect(vid.w).toBe(552);
    expect(vid.h).toBe(312);
    expect(vid.wireShape).toBe("rect");
    expect(vid.fillStyle).toBe("fill");

    e.setTool("wire:map");
    click(e, 800, 300);
    const map = lastWire(e);
    expect(map.w).toBe(240);
    expect(map.h).toBe(168);

    for (const el of [ov, vid, map]) {
      dblClick(e, el.x + 20, el.y + 20);
      expect(e.editingId).toBe(null);
    }
  });

  it("Tooltip is immediately editable, grows for multiline text, and slides its arrow handle", () => {
    const e = setup();
    e.setTool("wire:tooltip");
    click(e, 400, 300);
    const tt = lastWire(e);
    expect(tt.kind).toBe("tooltip");
    expect(tt.w).toBe(68);
    expect(tt.h).toBe(38);
    expect(tt.size).toBe("s");
    expect(tooltipArrowSideOf(tt)).toBe("bottom");
    expect(e.editingId).toBe(tt.id);

    e.setEditText("Line one\nMuch longer second line");
    e.stopEditing();
    const grown = e.scene.get(tt.id) as WireElement;
    expect(grown.w).toBeGreaterThan(68);
    expect(grown.h).toBeGreaterThan(38);

    // Drag arrow handle right
    const hp = tooltipArrowHandlePos(grown);
    e.pointerDown({
      x: hp.x,
      y: hp.y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    e.pointerMove({
      x: grown.x + grown.w - 10,
      y: hp.y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    e.pointerUp({
      x: grown.x + grown.w - 10,
      y: hp.y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    const slid = e.scene.get(tt.id) as WireElement;
    expect(slid.arrowOffset!).toBeGreaterThan(0.6);

    const topBounds = tooltipBoundsForText(slid, slid.text, "l", "top");
    expect(topBounds.h).toBeGreaterThan(38);
  });

  it("Stars defaults to 96x16 rating 4, scales to XXL, drags rating handle, and supports Add label", () => {
    const e = setup();
    e.setTool("wire:stars");
    click(e, 400, 300);
    const st = lastWire(e);
    expect(st.kind).toBe("stars");
    expect(st.w).toBe(96);
    expect(st.h).toBe(16);
    expect(starsRatingOf(st)).toBe(4);
    expect(e.editingId).toBe(null);

    // XXL size ~201x33
    const xxl = wireSizePatch(st, "xxl");
    expect(xxl.w).toBe(201);
    expect(xxl.h).toBe(33);

    // Drag rating handle left to ~2 stars
    const hp = starsHandlePos(st);
    e.pointerDown({
      x: hp.x,
      y: hp.y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    e.pointerMove({
      x: st.x + st.w * 0.4,
      y: hp.y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    e.pointerUp({
      x: st.x + st.w * 0.4,
      y: hp.y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    expect(starsRatingOf(e.scene.get(st.id) as WireElement)).toBe(2);

    // Add label makes it editable
    e.updateSelected("Add label", () => ({ showLabel: true, label: "5 stars" }));
    dblClick(e, st.x + 20, st.y + 8);
    expect(e.editingId).toBe(st.id);
    expect(e.editPart).toBe("label");
  });

  it("Tag is immediately editable, auto-widens with text and icon, and switches Fill/Outline", () => {
    const e = setup();
    e.setTool("wire:tag");
    click(e, 400, 300);
    const tg = lastWire(e);
    expect(tg.kind).toBe("tag");
    expect(tg.w).toBe(47);
    expect(tg.h).toBe(30);
    expect(e.editingId).toBe(tg.id);

    e.setEditText("Design review");
    e.stopEditing();
    const wide = e.scene.get(tg.id) as WireElement;
    expect(wide.w).toBeGreaterThan(80);
    const withIcon = tagBoundsForText(wide, wide.text, "m", "star");
    expect(withIcon.w).toBeGreaterThan(wide.w);
  });

  it("all 10 components survive save and reload cleanly", () => {
    const e = setup();
    const kinds = [
      "lorem",
      "block",
      "circle",
      "cross",
      "overlay",
      "tooltip",
      "stars",
      "video",
      "map",
      "tag",
    ] as const;
    kinds.forEach((k, idx) => {
      e.setTool(`wire:${k}`);
      click(e, 100 + idx * 80, 200);
      e.stopEditing();
    });
    const raw = serializeBoard(
      { id: "b-miss", name: "Missing", createdAt: 0, modifiedAt: 0 },
      e.scene.toJSON(),
    );
    const reloaded = sceneFromFile(parseBoard(raw));
    const loadedKinds = Object.values(reloaded.elements)
      .filter((el): el is WireElement => el.type === "wire")
      .map((el) => el.kind)
      .sort();
    expect(loadedKinds).toEqual([...kinds].sort());
  });
});
