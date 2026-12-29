import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { worldToScreen } from "../src/lib/canvas/camera";
import { makeSection } from "../src/lib/canvas/elements";
import { mindToggle } from "../src/lib/canvas/mindmap";
import { pasteAsMindMap } from "../src/lib/canvas/menu";
import type { MindNodeElement, Point } from "../src/lib/canvas/types";

const P = (p: Point) => ({
  ...p,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});

function setup(zoom = 1, name = "Above") {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  pasteAsMindMap(
    e,
    "Root\n  Above\n    Above one\n      Deep\n    Above two\n  Below\n    Below one\n    Below two\n  Leaf",
    { x: 100, y: 300 },
  );
  e.scene.setSelection([]);
  const node = (text = name) =>
    e.scene.ordered().find((n): n is MindNodeElement => n.type === "mindnode" && n.text === text)!;
  const n = node();
  e.setCamera({ zoom, ox: 700 - (n.x + n.w) * zoom, oy: 450 - (n.y + n.h / 2) * zoom });
  const screen = (p: Point) => P(worldToScreen(e.camera, p));
  const label = () => screen({ x: node().x + node().w / 2, y: node().y + node().h / 2 });
  const dot = (dx = 0, dy = 0) => {
    const p = screen(mindToggle(node()));
    return P({ x: p.x + dx, y: p.y + dy });
  };
  const away = () => P({ x: 20, y: 20 });
  const click = (p: ReturnType<typeof P>) => {
    e.pointerDown(p);
    e.pointerUp(p);
  };
  return { e, node, screen, label, dot, away, click };
}

describe("mind map collapse circle", () => {
  for (const name of ["Root", "Above", "Below", "Above one"]) {
    for (const zoom of [0.1, 0.25, 0.5, 1, 2, 4]) {
      it(`reaches, collapses and expands ${name} at ${zoom * 100}% zoom`, () => {
        const { e, node, screen, label, dot, away, click } = setup(zoom, name);
        const id = node().id;
        e.pointerMove(label());
        expect(e.hoverId).toBe(id);
        expect(e.cursor).not.toBe("pointer");

        // Start at the upper-right part of the text and travel diagonally to the circle.
        const start = screen({ x: node().x + node().w - 1, y: node().y + 1 });
        const end = dot();
        for (let i = 0; i <= 20; i++) {
          e.pointerMove(
            P({
              x: start.x + ((end.x - start.x) * i) / 20,
              y: start.y + ((end.y - start.y) * i) / 20,
            }),
          );
          expect(e.hoverId, `step ${i}`).toBe(id);
        }
        expect(e.cursor).toBe("pointer");

        click(dot());
        expect(node().collapsed).toBe(true);
        expect(node().hiddenCount).toBeGreaterThan(0);
        e.pointerMove(away());
        expect(e.hoverId).toBeNull();
        expect(e.cursor).toBe("default");

        e.pointerMove(dot());
        expect(e.cursor).toBe("pointer");
        click(dot());
        expect(node().collapsed).toBe(false);

        e.undo();
        expect(node().collapsed).toBe(true);
        e.undo();
        expect(node().collapsed).toBe(false);
        e.redo();
        expect(node().collapsed).toBe(true);
      });
    }
  }

  it("keeps the circle across the whole gap and accepts a click slightly beside it", () => {
    const { e, node, screen, label, dot, away, click } = setup();
    e.pointerMove(label());
    for (let dx = 0; dx <= 16; dx++) {
      for (const dy of [-12, 0, 12]) {
        e.pointerMove(label());
        e.pointerMove(screen({ x: node().x + node().w + dx, y: node().y + node().h / 2 + dy }));
        expect(e.hoverId, `gap ${dx}, ${dy}`).toBe(node().id);
      }
    }
    const near = dot(0, 10);
    e.pointerMove(near);
    expect(e.cursor).toBe("pointer");
    click(near);
    expect(node().collapsed).toBe(true);

    e.pointerMove(away());
    e.pointerMove(dot(0, -11));
    expect(e.cursor).toBe("pointer");
    click(dot(0, -11));
    expect(node().collapsed).toBe(false);
  });

  it("reveals the circle when approached directly, and leaves leaf nodes alone", () => {
    const { e, node, screen, dot, away } = setup();
    e.pointerMove(dot());
    expect(e.hoverId).toBe(node().id);
    expect(e.cursor).toBe("pointer");
    e.pointerMove(away());
    expect(e.hoverId).toBeNull();

    const leaf = screen(mindToggle(node("Leaf")));
    e.pointerMove(leaf);
    expect(e.hoverId).toBeNull();
    expect(e.mindToggleAt(e.toWorld(leaf))).toBeNull();
    expect(e.cursor).toBe("default");
  });

  it("clicking in the gap does not collapse, and double-clicking the circle creates nothing", () => {
    const { e, node, screen, label, dot, click } = setup();
    const count = e.scene.size;
    e.pointerMove(label());
    // Clicking above the connecting line only dismisses the selection.
    const gap = screen({ x: node().x + node().w + 2, y: node().y + node().h / 2 });
    e.pointerMove(gap);
    expect(e.hoverId).toBe(node().id);
    click(gap);
    expect(node().collapsed).toBe(false);

    e.scene.setSelection([]);
    e.pointerMove(dot());
    click(dot());
    click(dot());
    e.doubleClick(dot());
    expect(node().collapsed).toBe(false);
    expect(e.scene.size).toBe(count);
    expect(e.editingId).toBeNull();

    // Normal double-click on the label still edits it.
    e.pointerMove(label());
    click(label());
    click(label());
    e.doubleClick(label());
    expect(e.editingId).toBe(node().id);
  });

  it("works inside a section and moves hover to the neighbouring node", () => {
    const { e, node, screen, label, dot } = setup();
    e.scene.transact("Add section", (tx) => tx.add(makeSection({ x: 0, y: 0, w: 1400, h: 1000 }), 0));
    e.pointerMove(label());
    e.pointerMove(screen({ x: node().x + node().w + 5, y: node().y + 1 }));
    expect(e.hoverId).toBe(node().id);
    e.pointerMove(dot());
    expect(e.hoverId).toBe(node().id);

    const below = node("Below");
    e.pointerMove(screen({ x: below.x + below.w / 2, y: below.y + below.h / 2 }));
    expect(e.hoverId).toBe(below.id);
  });

  it("preserves panning cursors and keyboard collapse and expansion", () => {
    const { e, node, dot } = setup();
    e.pointerMove(dot());
    e.setTool("hand");
    expect(e.cursor).toBe("grab");
    e.setTool("select");
    e.scene.setSelection([node().id]);
    const slash = { ...P({ x: 0, y: 0 }), key: "/", metaKey: true };
    e.keyDown(slash);
    expect(node().collapsed).toBe(true);
    e.keyDown({ ...slash, key: "ArrowRight", metaKey: false });
    expect(node().collapsed).toBe(false);
  });
});
