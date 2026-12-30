import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { makeSection } from "../src/lib/canvas/elements";
import { makeFrame, wireLabelRect } from "../src/lib/canvas/wireframe";
import type { WireElement, WireKind } from "../src/lib/canvas/types";

const P = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});
function setup(mode: "diagram" | "wireframe" = "wireframe") {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  e.setCamera({ zoom: 1, ox: 0, oy: 0 });
  e.setMode(mode);
  return e;
}
function click(e: Editor, x: number, y: number) {
  e.pointerMove(P(x, y));
  e.pointerDown(P(x, y));
  e.pointerUp(P(x, y));
}
function place(e: Editor, tool: string, x: number, y: number) {
  e.setTool(tool);
  click(e, x, y);
  e.stopEditing();
  e.setTool("select");
  e.scene.setSelection([]);
  return e.scene.ordered()[e.scene.ordered().length - 1]!;
}
function drag(e: Editor, from: [number, number], to: [number, number]) {
  e.pointerMove(P(...from));
  e.pointerDown(P(...from));
  e.pointerMove(P((from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
  e.pointerMove(P(...to));
  e.pointerUp(P(...to));
}

describe("Text, lorem placement preview", () => {
  it.each(["wire:lorem", "wire:block"])(
    "%s keeps the same text while the mouse moves and places it",
    (tool) => {
      const e = setup();
      e.setTool(tool);
      const seeds = new Set<number | undefined>();
      for (const [x, y] of [
        [300, 300],
        [500, 420],
        [700, 260],
        [420, 600],
      ]) {
        e.pointerMove(P(x!, y!));
        seeds.add((e.placementGhost() as WireElement).seed);
      }
      expect(seeds.size).toBe(1);
      click(e, 420, 600);
      const placed = e.scene.ordered()[0] as WireElement;
      expect(placed.seed).toBe([...seeds][0]);
    },
  );

  it("a newly picked lorem gets its own text again", () => {
    const e = setup();
    e.setTool("wire:lorem");
    e.pointerMove(P(300, 300));
    const first = (e.placementGhost() as WireElement).seed;
    click(e, 300, 300);
    e.setTool("wire:lorem");
    e.pointerMove(P(800, 300));
    const second = (e.placementGhost() as WireElement).seed;
    expect(second).not.toBe(first);
  });
});

describe("wireframe components have no connection dots", () => {
  const kinds: WireKind[] = [
    "button",
    "input",
    "checkbox",
    "dropdown",
    "avatar",
    "image",
    "textarea",
    "slider",
    "progress",
    "table",
    "switch",
    "link",
    "tag",
    "stars",
    "tooltip",
  ];
  it.each(kinds)("%s shows no triggers on hover or when selected", (kind) => {
    const e = setup();
    const el = place(e, "wire:" + kind, 400, 300);
    e.pointerMove(P(el.x + el.w / 2, el.y + el.h / 2));
    expect(e.triggerHost).toBeNull();
    click(e, el.x + el.w / 2, el.y + el.h / 2);
    e.stopEditing();
    e.scene.setSelection([el.id]);
    e.pointerMove(P(el.x + el.w + 40, el.y + el.h / 2));
    expect(e.triggerHost).toBeNull();
    // pressing just outside the right edge starts no connection
    e.pointerDown(P(el.x + el.w + 2, el.y + el.h / 2));
    expect(e.interactionKind).not.toBe("connect");
    e.pointerUp(P(el.x + el.w + 2, el.y + el.h / 2));
  });

  it("diagram shapes show triggers only when selected (never on hover)", () => {
    const e = setup("diagram");
    const el = place(e, "rect", 400, 300);
    e.pointerMove(P(el.x + el.w / 2, el.y + el.h / 2));
    expect(e.triggerHost).toBeNull();
    e.scene.setSelection([el.id]);
    expect(e.triggerHost).toBe(el.id);
  });
});

describe("sections", () => {
  it("can be selected and dragged from the title tab and from the body", () => {
    for (const where of ["tab", "body"] as const) {
      const e = setup("diagram");
      const sec = makeSection({ x: 200, y: 200, w: 600, h: 384 });
      e.scene.transact("Add section", (tx) => tx.add(sec, 0));
      const [x, y] = where === "tab" ? [sec.x + 15, sec.y - 10] : [sec.x + 300, sec.y + 200];
      expect(e.hitTest({ x, y })?.id, where).toBe(sec.id);
      drag(e, [x, y], [x + 48, y + 36]);
      const moved = e.scene.get(sec.id)!;
      expect(moved.x - sec.x, where).toBeGreaterThan(36);
      expect(moved.y - sec.y, where).toBeGreaterThan(24);
      expect([...e.scene.selection], where).toEqual([sec.id]);
    }
  });

  it("elements inside a section are still picked before the section", () => {
    const e = setup("diagram");
    const sec = makeSection({ x: 200, y: 200, w: 600, h: 384 });
    e.scene.transact("Add section", (tx) => tx.add(sec, 0));
    const r = place(e, "rect", 300, 300);
    expect(e.hitTest({ x: r.x + 10, y: r.y + 10 })?.id).toBe(r.id);
  });
});

describe("component labels", () => {
  function labelled(kind = "input") {
    const e = setup();
    const el = place(e, "wire:" + kind, 400, 300) as WireElement;
    e.scene.transact("Add label", (tx) => tx.update(el.id, { showLabel: true, label: "Label" }));
    return { e, el: e.scene.get(el.id) as WireElement };
  }

  it("hovering anywhere on the label marks it editable and shows a text cursor", () => {
    const { e, el } = labelled();
    const lr = wireLabelRect(el)!;
    e.pointerMove(P(lr.x + lr.w - 6, lr.y + lr.h / 2));
    expect(e.hoverLabel).toBe(el.id);
    expect(e.cursor).toBe("text");
    e.pointerMove(P(el.x + el.w / 2, el.y + el.h / 2));
    expect(e.hoverLabel).toBeNull();
  });

  it("a click on the far end of the label selects the component, a second click edits the label", () => {
    const { e, el } = labelled();
    const lr = wireLabelRect(el)!;
    const far: [number, number] = [lr.x + lr.w - 6, lr.y + lr.h / 2];
    click(e, ...far);
    expect([...e.scene.selection]).toEqual([el.id]);
    expect(e.editingId).toBeNull();
    click(e, ...far);
    expect(e.editingId).toBe(el.id);
    expect(e.editPart).toBe("label");
  });

  it("a second click on the bottom of the label edits it, including over the top resize handles", () => {
    const { e, el } = labelled();
    const lr = wireLabelRect(el)!;
    const bottom = lr.y + lr.h - 1;
    for (const x of [lr.x + 1, lr.x + lr.w / 2, lr.x + el.w - 1]) {
      e.stopEditing();
      e.scene.setSelection([]);
      click(e, el.x + 20, el.y + 12);
      e.pointerMove(P(x, bottom));
      expect(e.hoverHandle).toBeNull();
      expect(e.cursor).toBe("text");
      click(e, x, bottom);
      expect(e.editingId).toBe(el.id);
      expect(e.editPart).toBe("label");
    }
  });

  it("double-clicking the label edits it", () => {
    const { e, el } = labelled("checkbox");
    const lr = wireLabelRect(el)!;
    e.doubleClick(P(lr.x + lr.w - 6, lr.y + lr.h / 2));
    expect(e.editingId).toBe(el.id);
    expect(e.editPart).toBe("label");
  });
});

describe("review fixes: sections and labels", () => {
  it("double-clicking a section body creates text, while its title tab edits the title", () => {
    const e = setup("diagram");
    const sec = makeSection({ x: 200, y: 200, w: 600, h: 384 });
    e.scene.transact("Add section", (tx) => tx.add(sec, 0));
    e.doubleClick(P(500, 400));
    const text = e.scene.ordered().find((el) => el.type === "text");
    expect(text).toBeDefined();
    expect(e.editingId).toBe(text!.id);
    e.stopEditing();
    e.doubleClick(P(215, 190));
    expect(e.editingId).toBe(sec.id);
  });

  it("keeps nested sections and frames pickable inside an outer section", () => {
    const e = setup("diagram");
    const outer = makeSection({ x: 100, y: 100, w: 1000, h: 700 });
    const inner = makeSection({ x: 200, y: 200, w: 300, h: 250 });
    const frame = makeFrame("plain", { x: 600, y: 300, w: 300, h: 300 });
    e.scene.transact("Add sections", (tx) => {
      tx.add(outer);
      tx.add(inner, 0);
      tx.add(frame, 0);
    });
    expect(e.hitTest({ x: 200, y: 350 })?.id).toBe(inner.id);
    expect(e.hitTest({ x: 215, y: 190 })?.id).toBe(inner.id);
    expect(e.hitTest({ x: 350, y: 350 })?.id).toBe(inner.id);
    expect(e.hitTest({ x: 600, y: 450 })?.id).toBe(frame.id);
    expect(e.hitTest({ x: 750, y: 450 }, { soft: true })?.id).toBe(frame.id);
    expect(e.hitTest({ x: 1050, y: 750 })?.id).toBe(outer.id);
  });

  it.each(["checkbox", "radio", "dropdown", "slider", "progress", "stars"])(
    "a second click anywhere on a %s label edits the label without toggling it",
    (kind) => {
      const e = setup();
      const placed = place(e, "wire:" + kind, 400, 300) as WireElement;
      e.scene.transact("Add label", (tx) => tx.update(placed.id, { showLabel: true, label: "Label" }));
      const el = e.scene.get(placed.id) as WireElement;
      const lr = wireLabelRect(el)!;
      const before = { state: el.state, checked: el.checked };
      for (const [x, y] of [
        [lr.x + lr.w - 6, lr.y + lr.h / 2],
        [lr.x + 3, el.y - 5],
      ]) {
        e.stopEditing();
        e.scene.setSelection([]);
        click(e, x!, y!);
        expect(e.editingId).toBeNull();
        click(e, x!, y!);
        expect(e.editingId).toBe(el.id);
        expect(e.editPart).toBe("label");
        const after = e.scene.get(el.id) as WireElement;
        expect({ state: after.state, checked: after.checked }).toEqual(before);
      }
    },
  );

  it("checkbox and radio still toggle when their control is clicked", () => {
    for (const kind of ["checkbox", "radio"]) {
      const e = setup();
      const el = place(e, "wire:" + kind, 400, 300) as WireElement;
      e.scene.transact("Add label", (tx) => tx.update(el.id, { showLabel: true, label: "Label" }));
      const before = (e.scene.get(el.id) as WireElement).checked;
      click(e, el.x + 5, el.y + el.h / 2);
      expect((e.scene.get(el.id) as WireElement).checked).not.toBe(before);
    }
  });

  it("clears the label hover when the pointer leaves the canvas", () => {
    const e = setup();
    const el = place(e, "wire:input", 400, 300) as WireElement;
    e.scene.transact("Add label", (tx) => tx.update(el.id, { showLabel: true, label: "Label" }));
    e.pointerMove(P(el.x + 10, el.y - 12));
    expect(e.hoverLabel).toBe(el.id);
    e.pointerLeave();
    expect(e.hoverLabel).toBeNull();
  });

  it("wireframe rectangles never show connection dots, even after switching back to diagram mode", () => {
    const pt = (x: number, y: number) => ({
      x,
      y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    const e = new Editor(new Scene(), { mac: true });
    e.setCamera({ zoom: 1, ox: 0, oy: 0 });
    e.setViewport(1280, 800);
    e.setMode("wireframe");
    e.setTool("rect");
    e.pointerDown(pt(200, 200));
    e.pointerUp(pt(200, 200));
    const wrect = e.scene.ordered()[0]!;
    expect(e.triggerHost).toBeNull();
    e.pointerMove(pt(wrect.x + wrect.w / 2, wrect.y + wrect.h / 2));
    expect(e.triggerHost).toBeNull();

    // Switching back to diagram mode still hides dots on the wireframe rectangle
    e.setMode("diagram");
    e.pointerMove(pt(wrect.x + wrect.w / 2, wrect.y + wrect.h / 2));
    expect(e.triggerHost).toBeNull();

    // A diagram rectangle still shows connection dots
    e.setTool("rect");
    e.pointerDown(pt(600, 200));
    e.pointerUp(pt(600, 200));
    e.stopEditing();
    const drect = e.scene.ordered()[1]!;
    e.pointerMove(pt(drect.x + drect.w / 2, drect.y + drect.h / 2));
    expect(e.triggerHost).toBe(drect.id);
  });
});
