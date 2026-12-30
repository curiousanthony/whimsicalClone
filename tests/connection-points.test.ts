import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import {
  connectionDotSides,
  makeIcon,
  makeSection,
  makeShape,
  makeSticky,
  makeText,
} from "../src/lib/canvas/elements";
import { fitWidth, linePatchFromPoints, makeFrame, makeWire } from "../src/lib/canvas/wireframe";
import { Keymap } from "../src/lib/canvas/keyboard";

const P = (x: number, y: number, extra: Partial<{ shiftKey: boolean; altKey: boolean }> = {}) => ({
  x,
  y,
  button: 0,
  shiftKey: extra.shiftKey ?? false,
  altKey: extra.altKey ?? false,
  metaKey: false,
  ctrlKey: false,
});

function setup(mode: "diagram" | "wireframe" = "diagram") {
  const e = new Editor(new Scene(), { mac: true });
  e.setCamera({ zoom: 1, ox: 0, oy: 0 });
  e.setViewport(1280, 800);
  e.setMode(mode);
  return e;
}

describe("Section 19: connection points by element type (Whimsical parity)", () => {
  it("connectionDotSides matches Whimsical for every element type", () => {
    expect(connectionDotSides(makeShape("rect", { x: 0, y: 0, w: 160, h: 80 }), "diagram")).toEqual([
      "top",
      "right",
      "bottom",
      "left",
    ]);
    expect(connectionDotSides(makeShape("diamond", { x: 0, y: 0, w: 160, h: 80 }), "diagram")).toEqual([
      "top",
      "right",
      "bottom",
      "left",
    ]);
    expect(
      connectionDotSides(
        { ...makeShape("rect", { x: 0, y: 0, w: 240, h: 168 }), wireframe: true },
        "diagram",
      ),
    ).toEqual([]);
    expect(
      connectionDotSides(makeIcon("star", { x: 0, y: 0, w: 48, h: 48 }, "outline", "#333333"), "diagram"),
    ).toEqual(["top", "right", "bottom", "left"]);
    expect(connectionDotSides(makeSticky({ x: 0, y: 0, w: 160, h: 160 }), "diagram")).toEqual(["right"]);
    expect(connectionDotSides(makeText({ x: 0, y: 0, w: 160, h: 24 }), "diagram")).toEqual([]);
    expect(connectionDotSides(makeSection({ x: 0, y: 0, w: 400, h: 300 }), "diagram")).toEqual([]);
    expect(connectionDotSides(makeFrame("window", { x: 0, y: 0, w: 800, h: 600 }), "diagram")).toEqual([]);
    expect(connectionDotSides(makeWire("image", { x: 0, y: 0, w: 240, h: 168 }), "diagram")).toEqual([]);
    expect(connectionDotSides(makeWire("button", { x: 0, y: 0, w: 88, h: 40 }), "wireframe")).toEqual([]);
  });

  it("never shows connection dots on hover, and shows them only when selected", () => {
    const e = setup("diagram");
    const rect = makeShape("rect", { x: 200, y: 200, w: 160, h: 80 });
    const sticky = makeSticky({ x: 500, y: 200, w: 160, h: 160 });
    const txt = makeText({ x: 800, y: 200, w: 160, h: 24 });
    e.scene.transact("Add", (tx) => {
      tx.add(rect);
      tx.add(sticky);
      tx.add(txt);
    });

    // Hovering unselected elements never sets triggerHost
    e.pointerMove(P(280, 240));
    expect(e.triggerHost).toBeNull();
    e.pointerMove(P(580, 280));
    expect(e.triggerHost).toBeNull();

    // Selecting diagram shape enables 4 dots; switching to wireframe mode immediately hides them
    e.scene.setSelection([rect.id]);
    expect(e.triggerHost).toBe(rect.id);
    e.setMode("wireframe");
    expect(e.triggerHost).toBeNull();
    e.setMode("diagram");
    expect(e.triggerHost).toBe(rect.id);

    // Selecting sticky enables only right-edge dot
    e.scene.setSelection([sticky.id]);
    expect(e.triggerHost).toBe(sticky.id);
    expect(e.dotAt({ x: sticky.x + sticky.w, y: sticky.y + sticky.h / 2 })).toBe("right");
    expect(e.dotAt({ x: sticky.x, y: sticky.y + sticky.h / 2 })).toBeNull();

    // Selecting text shows no connection dots
    e.scene.setSelection([txt.id]);
    expect(e.triggerHost).toBeNull();
  });
});

describe("CodeRabbit review fixes", () => {
  it("diagonal line resize scales original endpoints across repeated pointer moves", () => {
    const e = setup("wireframe");
    const line = {
      ...makeWire("line", { x: 100, y: 100, w: 100, h: 100 }),
      ...linePatchFromPoints({ x: 100, y: 100 }, { x: 200, y: 200 }),
    };
    e.scene.transact("Add line", (tx) => tx.add(line));
    e.scene.setSelection([line.id]);
    // Drag NW handle upward repeatedly to (100, 50)
    e.pointerDown(P(line.x, line.y));
    e.pointerMove(P(100, 50));
    e.pointerMove(P(100, 50));
    e.pointerMove(P(100, 50));
    e.pointerUp(P(100, 50));
    const after = e.scene.get(line.id)!;
    expect(after.y + after.h).toBeCloseTo(200, 0);
  });

  it("Alt-resize clamping keeps original center when hitting min width", () => {
    const e = setup("wireframe");
    const inp = makeWire("input", { x: 100, y: 200, w: 220, h: 40 });
    e.scene.transact("Add input", (tx) => tx.add(inp));
    e.scene.setSelection([inp.id]);
    // Alt-drag east handle inward past minW (152)
    e.pointerDown(P(320, 220, { altKey: true }));
    e.pointerMove(P(230, 220, { altKey: true }));
    e.pointerUp(P(230, 220, { altKey: true }));
    const after = e.scene.get(inp.id)!;
    expect(after.w).toBe(152);
    expect(after.x + after.w / 2).toBeCloseTo(210, 1);
  });

  it("multi-selection resize preserves affine positioning of horizontal-only components", () => {
    const e = setup("wireframe");
    const rect = makeShape("rect", { x: 100, y: 100, w: 400, h: 300 });
    const inp = makeWire("input", { x: 150, y: 250, w: 220, h: 40 });
    e.scene.transact("Add", (tx) => {
      tx.add(rect);
      tx.add(inp);
    });
    e.scene.setSelection([rect.id, inp.id]);
    e.pointerDown(P(500, 400));
    e.pointerMove(P(700, 550));
    e.pointerUp(P(700, 550));
    const afterInp = e.scene.get(inp.id)!;
    expect(afterInp.y).toBeCloseTo(325, 1);
    expect(afterInp.h).toBe(40);
  });

  it("shifted '=' on Digit0 still triggers zoomIn instead of zoom100", () => {
    const km = new Keymap();
    const hits: string[] = [];
    km.register(
      { id: "zoomIn", key: "=", run: () => hits.push("zoomIn") },
      { id: "zoom100", key: "0", run: () => hits.push("zoom100") },
    );
    km.handle(
      { key: "=", code: "Digit0", shiftKey: true, altKey: false, metaKey: false, ctrlKey: false },
      "diagram",
      true,
    );
    expect(hits).toEqual(["zoomIn"]);
  });

  it("fitWidth keeps text-style (Link) Buttons compact when edited", () => {
    const linkBtn = {
      ...makeWire("button", { x: 0, y: 0, w: 60, h: 24 }),
      variant: "text" as const,
      text: "Link",
    };
    const w = fitWidth(linkBtn, "Link");
    expect(w).toBeLessThan(80);
  });
});
