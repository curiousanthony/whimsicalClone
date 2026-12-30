import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { makeShape } from "../src/lib/canvas/elements";

const pt = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});

function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setCamera({ zoom: 1, ox: 0, oy: 0 });
  e.setViewport(1280, 800);
  return e;
}

describe("Placement alignment guides before clicking", () => {
  it("shows pink guides and snaps placement for shapes, components, text, frames, and mind maps", () => {
    const e = setup();
    const anchor = makeShape("rect", { x: 300, y: 200, w: 160, h: 80 });
    e.scene.transact("Add anchor", (tx) => tx.add(anchor));

    // 1. Shape (rect, default w=192, top-left anchored) hovering so its center X is near anchor's center X (380)
    // Pointer at x=287 -> snapValue(287)=288 -> centerX=384 (within 6px of 380) -> snaps to 380
    e.setTool("rect");
    e.pointerMove(pt(287, 420));
    const shapeGuides = e.placementGuides();
    expect(shapeGuides.some((g) => g.axis === "x" && Math.abs(g.at - 380) < 0.5)).toBe(true);
    // Clicking snaps the placed rect's center to x=380
    e.pointerDown(pt(287, 420));
    e.pointerUp(pt(287, 420));
    const placedRect = e.scene.ordered()[e.scene.ordered().length - 1]!;
    expect(placedRect.x + placedRect.w / 2).toBeCloseTo(380, 1);

    // 2. Wireframe component (button, top-left anchored) hovering near anchor's left edge (300)
    e.setMode("wireframe");
    e.setTool("wire:button");
    e.pointerMove(pt(302, 560));
    const wireGuides = e.placementGuides();
    expect(wireGuides.some((g) => g.axis === "x" && Math.abs(g.at - 300) < 0.5)).toBe(true);

    // 3. Text tool hovering near anchor's left edge (300)
    e.setTool("text");
    e.pointerMove(pt(303, 620));
    const textGuides = e.placementGuides();
    expect(textGuides.some((g) => g.axis === "x" && Math.abs(g.at - 300) < 0.5)).toBe(true);

    // 4. Mind map tool (top-left anchored) hovering near anchor's top edge (200)
    e.setMode("diagram");
    e.setTool("mindmap");
    e.pointerMove(pt(680, 202));
    const mindGuides = e.placementGuides();
    expect(mindGuides.some((g) => g.axis === "y" && Math.abs(g.at - 200) < 0.5)).toBe(true);

    // 5. Frame tool (top-left anchored) hovering near anchor's left edge (300)
    e.setMode("wireframe");
    e.setTool("frame:iphone");
    e.pointerMove(pt(302, 500));
    const frameGuides = e.placementGuides();
    expect(frameGuides.some((g) => g.axis === "x" && Math.abs(g.at - 300) < 0.5)).toBe(true);

    // 6. Select tool -> no placement guides
    e.setTool("select");
    expect(e.placementGuides()).toEqual([]);
  });
});
