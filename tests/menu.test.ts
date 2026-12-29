import { beforeEach, describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { worldToScreen } from "../src/lib/canvas/camera";
import { makeConnector, makeShape } from "../src/lib/canvas/elements";
import { mindToggle } from "../src/lib/canvas/mindmap";
import {
  deleteKeepingConnections,
  mermaidOf,
  outline,
  pasteAsMindMap,
  pasteAsStickies,
  removeBoardThumbnail,
  resetDefaultStyles,
  reverseConnectors,
  saveAsDefaultStyle,
  selectionIsThumbnail,
  setBoardThumbnail,
  textOf,
} from "../src/lib/canvas/menu";
import { imageElements } from "../src/lib/canvas/exportImage";
import type { BoardElement, ConnectorElement, MindNodeElement, ShapeElement } from "../src/lib/canvas/types";

const P = (x: number, y: number, o: Partial<{ shiftKey: boolean }> = {}) => ({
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
function click(e: Editor, x: number, y: number) {
  e.pointerMove(P(x, y));
  e.pointerDown(P(x, y));
  e.pointerUp(P(x, y));
}
const shapes = (e: Editor) => e.scene.ordered().filter((x): x is ShapeElement => x.type === "shape");
const connectors = (e: Editor) =>
  e.scene.ordered().filter((x): x is ConnectorElement => x.type === "connector");
/** Three shapes A → B → C in a row. */
function chain(e: Editor, labels = ["A", "B", "C"]) {
  const els = labels.map((t, i) => makeShape("rect", { x: i * 240, y: 0, w: 144, h: 72 }, { text: t }));
  e.scene.transact("seed", (tx) => {
    els.forEach((s) => tx.add(s));
    for (let i = 0; i < els.length - 1; i++) {
      const a = els[i]!,
        b = els[i + 1]!;
      tx.add(
        makeConnector(
          { id: a.id, side: "right", x: a.x + a.w, y: 36 },
          { id: b.id, side: "left", x: b.x, y: 36 },
          { text: i === 0 ? "yes" : "" },
        ),
      );
    }
  });
  return els;
}

beforeEach(() => resetDefaultStyles());

describe("tool panels replace the toolbar and stay while an item is armed", () => {
  it("Components stays open while a component is armed, closes after placing it", () => {
    const e = setup();
    e.setMode("wireframe");
    e.keyDown(key("e"));
    expect(e.openPanel).toBe("components");
    e.setTool("wire:checkbox");
    expect(e.openPanel).toBe("components");
    click(e, 500, 400);
    expect(e.scene.ordered().some((x) => x.type === "wire" && x.kind === "checkbox")).toBe(true);
    expect(e.openPanel).toBeNull();
    expect(e.tool).toBe("select");
  });
  it("Icons stays open while an icon follows the cursor; Esc closes it", () => {
    const e = setup();
    e.keyDown(key("x"));
    expect(e.openPanel).toBe("icons");
    e.pickIcon("cloud");
    expect(e.openPanel).toBe("icons");
    e.keyDown(key("Escape"));
    expect(e.openPanel).toBeNull();
  });
  it("a click on the canvas with a panel open and nothing armed closes it", () => {
    const e = setup();
    e.keyDown(key("s"));
    expect(e.openPanel).toBe("shapes");
    click(e, 600, 600);
    expect(e.openPanel).toBeNull();
    expect(e.scene.size).toBe(0);
  });
});

describe("placement preview follows the cursor", () => {
  it("an armed component is previewed where the click will put it", () => {
    const e = setup();
    e.setMode("wireframe");
    e.setTool("wire:checkbox");
    e.pointerMove(P(500, 400));
    const g = e.placementGhost()!;
    expect(g).toMatchObject({ type: "wire", kind: "checkbox" });
    click(e, 500, 400);
    const placed = e.scene.ordered()[0]!;
    expect({ x: placed.x, y: placed.y, w: placed.w, h: placed.h }).toEqual({
      x: g.x,
      y: g.y,
      w: g.w,
      h: g.h,
    });
  });
  it("icons and diagram shapes are previewed too; text, nothing armed and a left pointer are not", () => {
    const e = setup();
    e.pickIcon("cloud");
    e.pointerMove(P(300, 300));
    expect(e.placementGhost()).toMatchObject({ type: "icon", name: "cloud" });
    e.setTool("rect");
    expect(e.placementGhost()).toMatchObject({ type: "shape", shape: "rect" });
    e.pointerLeave();
    expect(e.placementGhost()).toBeNull();
    e.pointerMove(P(300, 300));
    e.setTool("text");
    expect(e.placementGhost()).toBeNull();
    e.setTool("select");
    expect(e.placementGhost()).toBeNull();
  });
});

describe("placing a diagram shape goes straight into typing", () => {
  it("rectangle, diamond and sticky open their text; wireframe boxes don't", () => {
    const e = setup();
    for (const k of ["r", "d", "n"]) {
      e.keyDown(key(k));
      click(e, 300 + 200 * ["r", "d", "n"].indexOf(k), 300);
      const el = e.scene.ordered().at(-1)!;
      expect(e.editingId).toBe(el.id);
      e.setEditText("Typed " + k);
      e.escape();
      expect((e.scene.get(el.id) as ShapeElement).text).toBe("Typed " + k);
    }
    e.setMode("wireframe");
    e.keyDown(key("r"));
    click(e, 300, 700);
    expect(e.editingId).toBeNull();
  });
});

describe("right-click actions", () => {
  it("Delete keeping connections joins A → B → C into A → C with the incoming arrow's label", () => {
    const e = setup();
    const [a, b, c] = chain(e);
    e.scene.setSelection([b!.id]);
    expect(deleteKeepingConnections(e)).toBe(1);
    expect(shapes(e).map((s) => s.text)).toEqual(["A", "C"]);
    expect(connectors(e)).toHaveLength(1);
    expect(connectors(e)[0]).toMatchObject({ start: { id: a!.id }, end: { id: c!.id }, text: "yes" });
    e.undo();
    expect(shapes(e)).toHaveLength(3);
    expect(connectors(e)).toHaveLength(2);
  });
  it("⌘⌫ deletes keeping connections through a chain of several deleted shapes", () => {
    const e = setup();
    const els = chain(e, ["A", "B", "C", "D"]);
    e.scene.setSelection([els[1]!.id, els[2]!.id]);
    e.keyDown(key("Backspace", { metaKey: true }));
    expect(connectors(e)).toHaveLength(1);
    expect(connectors(e)[0]).toMatchObject({ start: { id: els[0]!.id }, end: { id: els[3]!.id } });
  });
  it("Save as default style: new shapes of that kind (and only that kind) get the look", () => {
    const e = setup();
    const [a] = chain(e, ["A"]);
    e.scene.transact("paint", (tx) => tx.update(a!.id, { style: { ...a!.style, fill: "#ffd6e7" } }));
    e.scene.setSelection([a!.id]);
    expect(saveAsDefaultStyle(e)).toBe(1);
    e.keyDown(key("r"));
    click(e, 600, 600);
    e.escape();
    expect(shapes(e).at(-1)!.style.fill).toBe("#ffd6e7");
    e.keyDown(key("d"));
    click(e, 900, 600);
    expect(shapes(e).at(-1)!.style.fill).not.toBe("#ffd6e7");
  });
  it("Set as board thumbnail marks just the selection; copies don't inherit it", () => {
    const e = setup();
    const [a, b] = chain(e, ["A", "B"]);
    e.scene.setSelection([a!.id]);
    setBoardThumbnail(e);
    expect(e.scene.get(a!.id)!.thumb).toBe(true);
    expect(e.scene.get(b!.id)!.thumb).toBeUndefined();
    expect(selectionIsThumbnail(e)).toBe(true);
    e.duplicate();
    expect(e.scene.ordered().filter((x) => x.thumb)).toHaveLength(1);
    removeBoardThumbnail(e);
    expect(e.scene.ordered().some((x) => x.thumb)).toBe(false);
  });
  it("Swap endpoints exchanges the start and end markers while keeping ends attached", () => {
    const e = setup();
    const [a, b] = chain(e, ["A", "B"]);
    const c = connectors(e)[0]!;
    expect(c.arrowStart).toBe("none");
    expect(c.arrowEnd).toBe("arrow");
    e.scene.setSelection([c.id]);
    reverseConnectors(e);
    expect(connectors(e)[0]).toMatchObject({
      start: { id: a!.id },
      end: { id: b!.id },
      arrowStart: "arrow",
      arrowEnd: "none",
    });
    reverseConnectors(e);
    expect(connectors(e)[0]).toMatchObject({
      start: { id: a!.id },
      end: { id: b!.id },
      arrowStart: "none",
      arrowEnd: "arrow",
    });
  });
  it("Copy as Mermaid writes a left-to-right flowchart with labels", () => {
    const e = setup();
    chain(e);
    const d = makeShape("diamond", { x: 0, y: 200, w: 120, h: 120 }, { text: 'Is it "ok"?' });
    e.scene.transact("d", (tx) => tx.add(d));
    expect(mermaidOf(e, e.scene.ordered())).toBe(
      [
        "flowchart LR",
        '  n1["A"]',
        '  n2["B"]',
        '  n3["C"]',
        '  n4{"Is it #quot;ok#quot;?"}',
        '  n1 -->|"yes"| n2',
        "  n2 --> n3",
      ].join("\n"),
    );
  });
  it("images include connectors running between selected shapes", () => {
    const e = setup();
    const [a, b, c] = chain(e);
    const ids = imageElements(e.scene, new Set([a!.id, b!.id]));
    expect(ids).toHaveLength(3);
    expect(ids).not.toContain(c!.id);
  });
});

describe("paste as and copy as text", () => {
  const text = "Launch\n  Marketing\n    Blog post\n    Newsletter\n  Product\n- Sales";
  it("outline() reads indents and strips bullets", () => {
    expect(outline("Root\n\t- One\n\t\t1. Deep\n* Two")).toEqual([
      { depth: 0, text: "Root" },
      { depth: 1, text: "One" },
      { depth: 2, text: "Deep" },
      { depth: 0, text: "Two" },
    ]);
  });
  it("Paste as ▸ Mind map builds the tree; Copy as ▸ Text gives the outline back", () => {
    const e = setup();
    expect(pasteAsMindMap(e, text, { x: 100, y: 100 })).toBe(6);
    const nodes = e.scene.ordered().filter((x): x is MindNodeElement => x.type === "mindnode");
    const root = nodes.find((n) => !n.parentId)!;
    expect(root.text).toBe("Launch");
    const byText = (t: string) => nodes.find((n) => n.text === t)!;
    expect(byText("Blog post").parentId).toBe(byText("Marketing").id);
    expect(byText("Sales").parentId).toBe(root.id);
    expect(textOf(e, nodes)).toBe(
      "- Launch\n  - Marketing\n    - Blog post\n    - Newsletter\n  - Product\n  - Sales",
    );
  });
  it("Paste as ▸ Sticky notes makes one note per line in rows of four", () => {
    const e = setup();
    expect(pasteAsStickies(e, text, { x: 0, y: 0 })).toBe(6);
    const notes = e.scene.ordered().filter((x) => x.type === "sticky") as (BoardElement & { text: string })[];
    expect(notes.map((n) => n.text)).toEqual([
      "Launch",
      "Marketing",
      "Blog post",
      "Newsletter",
      "Product",
      "Sales",
    ]);
    expect(new Set(notes.slice(0, 4).map((n) => n.y)).size).toBe(1);
    expect(notes[4]!.y).toBeGreaterThan(notes[0]!.y);
  });
});

describe("mind map fold circle", () => {
  it("clicking the count circle expands; the ring on a hovered open node collapses it", () => {
    const e = setup();
    pasteAsMindMap(e, "Root\n  A\n    A1\n  B", { x: 100, y: 300 });
    const nodes = () => e.scene.ordered().filter((x): x is MindNodeElement => x.type === "mindnode");
    const a = () => nodes().find((n) => n.text === "A")!;
    e.mindToggleCollapse(a().id);
    expect(a().collapsed).toBe(true);
    const at = (n: MindNodeElement) => worldToScreen(e.camera, mindToggle(n));
    let p = at(a());
    click(e, p.x, p.y);
    expect(a().collapsed).toBe(false);
    // hover the label, then the ring that appears after it
    const label = worldToScreen(e.camera, { x: a().x + 4, y: a().y + a().h / 2 });
    e.pointerMove(P(label.x, label.y));
    p = at(a());
    e.pointerMove(P(p.x, p.y));
    expect(e.hoverId).toBe(a().id);
    e.pointerDown(P(p.x, p.y));
    e.pointerUp(P(p.x, p.y));
    expect(a().collapsed).toBe(true);
    // a leaf has no ring
    const b = nodes().find((n) => n.text === "B")!;
    const q = at(b);
    expect(e.mindToggleAt(e.toWorld(q))).toBeNull();
  });
});
