import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { worldToScreen } from "../src/lib/canvas/camera";
import { childrenOf, mindAddDotScreen, mindToggle, subtree } from "../src/lib/canvas/mindmap";
import { pasteAsMindMap } from "../src/lib/canvas/menu";
import { parseBoard, sceneFromFile, serializeBoard } from "../src/lib/storage/format";
import type { MindNodeElement, Point } from "../src/lib/canvas/types";

const P = (p: Point) => ({
  ...p,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});

function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1600, 1000);
  pasteAsMindMap(
    e,
    "Central\n  Branch A\n    Leaf A1\n    Leaf A2\n  Branch B\n    Leaf B1\n      Deep B\n  Branch C",
    { x: 500, y: 400 },
  );
  e.escape();
  const byText = (text: string) =>
    e.scene.ordered().find((n): n is MindNodeElement => n.type === "mindnode" && n.text === text)!;
  const kids = (id: string, side?: "left" | "right") =>
    childrenOf(e.scene.data.elements, e.scene.data.order, id, side);
  const screen = (p: Point) => P(worldToScreen(e.camera, p));
  const click = (p: Point) => {
    const pt = P(p);
    e.pointerMove(pt);
    e.pointerDown(pt);
    e.pointerUp(pt);
  };
  return { e, byText, kids, screen, click };
}

describe("mind map quick-add mouse indicators", () => {
  it("right indicator hovers with pointer cursor and adds a child in edit mode (leaf, branch with kids, root)", () => {
    const { e, byText, kids, click } = setup();

    // 1. Leaf node ("Branch C")
    const leaf = byText("Branch C");
    e.scene.setSelection([leaf.id]);
    const leafDot = mindAddDotScreen(e.camera, leaf, "child", false)!;
    expect(leafDot).not.toBeNull();
    e.pointerMove(P(leafDot));
    expect(e.hoverMindAdd).toEqual({ id: leaf.id, kind: "child" });
    expect(e.cursor).toBe("pointer");

    click(leafDot);
    expect(e.editingId).not.toBeNull();
    e.setEditText("Leaf C1");
    e.stopEditing();
    expect(kids(leaf.id).map((k) => k.text)).toEqual(["Leaf C1"]);

    // 2. Node that now has a child: right indicator sits past the fold ring and doesn't collapse on click
    const updatedLeaf = byText("Branch C");
    e.scene.setSelection([updatedLeaf.id]);
    const foldPt = worldToScreen(e.camera, mindToggle(updatedLeaf));
    const childDotAfterFold = mindAddDotScreen(e.camera, updatedLeaf, "child", true)!;
    expect(childDotAfterFold.x).toBeGreaterThan(foldPt.x + 12);
    e.pointerMove(P(childDotAfterFold));
    expect(e.hoverMindAdd).toEqual({ id: updatedLeaf.id, kind: "child" });
    click(childDotAfterFold);
    expect(byText("Branch C").collapsed).toBe(false);
    expect(e.editingId).not.toBeNull();
    e.setEditText("Leaf C2");
    e.stopEditing();
    expect(kids(updatedLeaf.id).map((k) => k.text)).toEqual(["Leaf C1", "Leaf C2"]);

    // 3. Root node: right indicator adds a new main branch
    const root = byText("Central");
    e.scene.setSelection([root.id]);
    const rootRight = mindAddDotScreen(e.camera, root, "child", true)!;
    click(rootRight);
    expect(e.editingId).not.toBeNull();
    e.setEditText("Branch D");
    e.stopEditing();
    expect(kids(root.id, "right").map((k) => k.text)).toEqual([
      "Branch A",
      "Branch B",
      "Branch C",
      "Branch D",
    ]);
  });

  it("bottom indicator exists on non-root nodes, hovers with pointer cursor, and adds a sibling below", () => {
    const { e, byText, kids, click } = setup();

    // Root has no bottom sibling indicator
    const root = byText("Central");
    expect(mindAddDotScreen(e.camera, root, "sibling", true)).toBeNull();

    // Branch A has a bottom sibling indicator; clicking inserts right below Branch A (before Branch B)
    const branchA = byText("Branch A");
    e.scene.setSelection([branchA.id]);
    const bottomDot = mindAddDotScreen(e.camera, branchA, "sibling", true)!;
    expect(bottomDot).not.toBeNull();
    expect(bottomDot.y).toBeGreaterThan(
      worldToScreen(e.camera, { x: branchA.x, y: branchA.y + branchA.h }).y,
    );

    e.pointerMove(P(bottomDot));
    expect(e.hoverMindAdd).toEqual({ id: branchA.id, kind: "sibling" });
    expect(e.cursor).toBe("pointer");

    click(bottomDot);
    expect(e.editingId).not.toBeNull();
    e.setEditText("Branch A-bis");
    e.stopEditing();
    expect(kids(root.id, "right").map((k) => k.text)).toEqual([
      "Branch A",
      "Branch A-bis",
      "Branch B",
      "Branch C",
    ]);
  });

  it("root left indicator grows bilateral left-side branches with left child dot, bottom sibling dot, and collapse", () => {
    const { e, byText, kids, click } = setup();
    const root = byText("Central");
    e.scene.setSelection([root.id]);

    const rootLeft = mindAddDotScreen(e.camera, root, "child-left", true)!;
    expect(rootLeft).not.toBeNull();
    expect(rootLeft.x).toBeLessThan(worldToScreen(e.camera, { x: root.x, y: root.y }).x);

    click(rootLeft);
    e.setEditText("Left One");
    e.stopEditing();

    const leftOne = byText("Left One");
    expect(leftOne.side).toBe("left");
    expect(leftOne.x + leftOne.w).toBeLessThan(root.x);

    // Left node's child dot is on its LEFT side
    e.scene.setSelection([leftOne.id]);
    const leftChildDot = mindAddDotScreen(e.camera, leftOne, "child", false)!;
    expect(leftChildDot.x).toBeLessThan(worldToScreen(e.camera, { x: leftOne.x, y: leftOne.y }).x);

    click(leftChildDot);
    e.setEditText("Left Child");
    e.stopEditing();
    const leftChild = byText("Left Child");
    expect(leftChild.side).toBe("left");
    expect(leftChild.x + leftChild.w).toBeLessThan(leftOne.x);

    // Bottom sibling dot on left node adds a left-side sibling
    e.scene.setSelection([byText("Left One").id]);
    const leftSiblingDot = mindAddDotScreen(e.camera, byText("Left One"), "sibling", true)!;
    click(leftSiblingDot);
    e.setEditText("Left Two");
    e.stopEditing();
    expect(kids(root.id, "left").map((k) => k.text)).toEqual(["Left One", "Left Two"]);

    // Left-side keyboard navigation: ArrowLeft goes to child, ArrowRight goes back to parent
    e.scene.setSelection([byText("Left One").id]);
    e.mindNavigate(byText("Left One").id, "ArrowLeft");
    expect([...e.scene.selection]).toEqual([leftChild.id]);
    e.mindNavigate(leftChild.id, "ArrowRight");
    expect([...e.scene.selection]).toEqual([byText("Left One").id]);
    e.mindNavigate(byText("Left One").id, "ArrowRight");
    expect([...e.scene.selection]).toEqual([root.id]);
  });
});

describe("mind map drag-to-reorder, reparent, preview stripe, and detach", () => {
  it("reorders a branch with its subtree above the first sibling with a preview stripe and 1-step undo", () => {
    const { e, byText, kids, screen } = setup();
    const root = byText("Central");
    const branchB = byText("Branch B");
    const branchA = byText("Branch A");

    const start = screen({ x: branchB.x + 10, y: branchB.y + branchB.h / 2 });
    const aboveA = screen({ x: branchA.x + 10, y: branchA.y - 24 });

    e.pointerDown(start);
    e.pointerMove(P({ x: start.x, y: start.y - 20 }));
    e.pointerMove(aboveA);

    // Preview stripe and ghost are active, and original subtree is faded in place
    expect(e.mindDropTarget).not.toBeNull();
    expect(e.mindDropTarget!.parentId).toBe(root.id);
    expect(e.mindDropTarget!.insertAt).toBe(0);
    expect(e.mindDragGhost?.id).toBe(branchB.id);
    expect(e.fadedMindBranchIds?.has(byText("Deep B").id)).toBe(true);

    e.pointerUp(aboveA);
    expect(e.mindDropTarget).toBeNull();
    expect(e.mindDragGhost).toBeNull();
    expect(kids(root.id, "right").map((k) => k.text)).toEqual(["Branch B", "Branch A", "Branch C"]);
    // Subtree moved with Branch B
    expect(byText("Leaf B1").parentId).toBe(branchB.id);
    expect(byText("Deep B").parentId).toBe(byText("Leaf B1").id);

    // Single undo restores original order
    e.undo();
    expect(kids(root.id, "right").map((k) => k.text)).toEqual(["Branch A", "Branch B", "Branch C"]);
  });

  it("reparents a branch with its subtree under another branch, inherits colour, and expands collapsed target", () => {
    const { e, byText, kids, screen } = setup();
    // Collapse Branch A first, then read post-layout coordinates
    e.mindToggleCollapse(byText("Branch A").id);
    const branchA = byText("Branch A");
    const branchB = byText("Branch B");
    expect(branchA.collapsed).toBe(true);

    const start = screen({ x: branchB.x + 10, y: branchB.y + branchB.h / 2 });
    const ontoA = screen({ x: branchA.x + branchA.w / 2, y: branchA.y + branchA.h / 2 });
    e.pointerDown(start);
    e.pointerMove(P({ x: start.x + 15, y: start.y - 15 }));
    e.pointerMove(ontoA);
    expect(e.mindDropTarget?.parentId).toBe(branchA.id);

    e.pointerUp(ontoA);
    expect(byText("Branch A").collapsed).toBe(false);
    expect(byText("Branch B").parentId).toBe(branchA.id);
    expect(byText("Branch B").colour).toBe(byText("Branch A").colour);
    expect(byText("Deep B").colour).toBe(byText("Branch A").colour);
    expect(kids(branchA.id).map((k) => k.text)).toContain("Branch B");

    e.undo();
    expect(byText("Branch B").parentId).toBe(byText("Central").id);
    expect(byText("Branch A").collapsed).toBe(true);
  });

  it("dragging a branch to the left of root switches it to a left-side branch", () => {
    const { e, byText, kids, screen } = setup();
    const root = byText("Central");
    const branchC = byText("Branch C");

    const start = screen({ x: branchC.x + 10, y: branchC.y + branchC.h / 2 });
    const leftOfRoot = screen({ x: root.x - 100, y: root.y + root.h / 2 });

    e.pointerDown(start);
    e.pointerMove(P({ x: start.x - 40, y: start.y }));
    e.pointerMove(leftOfRoot);
    expect(e.mindDropTarget?.parentId).toBe(root.id);
    expect(e.mindDropTarget?.side).toBe("left");

    e.pointerUp(leftOfRoot);
    expect(byText("Branch C").side).toBe("left");
    expect(byText("Branch C").x + byText("Branch C").w).toBeLessThan(root.x);
    expect(kids(root.id, "left").map((k) => k.text)).toEqual(["Branch C"]);
  });

  it("dropping a branch far from any node detaches its whole subtree into a standalone mind map, undoable in 1 step", () => {
    const { e, byText, screen } = setup();
    const root = byText("Central");
    const branchB = byText("Branch B");
    const subIds = subtree(e.scene.data.elements, e.scene.data.order, branchB.id);
    expect(subIds).toHaveLength(3); // Branch B, Leaf B1, Deep B

    const start = screen({ x: branchB.x + 10, y: branchB.y + branchB.h / 2 });
    const farAway = screen({ x: branchB.x + 50, y: branchB.y + 420 });

    e.pointerDown(start);
    e.pointerMove(P({ x: start.x, y: start.y + 50 }));
    e.pointerMove(farAway);

    // Beyond detach distance -> no preview stripe
    expect(e.mindDropTarget).toBeNull();
    expect(e.mindDragGhost?.id).toBe(branchB.id);

    e.pointerUp(farAway);
    const detached = byText("Branch B");
    expect(detached.parentId).toBeNull();
    expect(detached.rootId).toBe(detached.id);
    expect(detached.anchor).toBeNull();
    expect(byText("Leaf B1").rootId).toBe(detached.id);
    expect(byText("Deep B").rootId).toBe(detached.id);

    // Persists through serialize/parse
    const json = serializeBoard({ id: "b", name: "m", createdAt: 0, modifiedAt: 0 }, e.scene.toJSON());
    const reloaded = new Scene(sceneFromFile(parseBoard(json)));
    const reloadedB = reloaded.get(detached.id) as MindNodeElement;
    expect(reloadedB.parentId).toBeNull();
    expect(reloadedB.rootId).toBe(detached.id);

    // Single undo re-attaches the whole subtree to Central
    e.undo();
    expect(byText("Branch B").parentId).toBe(root.id);
    expect(byText("Branch B").rootId).toBe(root.id);
    expect(byText("Deep B").rootId).toBe(root.id);
  });

  it("dragging a branch from one mind map onto another mind map reparents it across maps", () => {
    const { e, byText, screen } = setup();
    // Detach Branch B first so we have two mind maps
    const branchB = byText("Branch B");
    const s1 = screen({ x: branchB.x + 10, y: branchB.y + branchB.h / 2 });
    const far = screen({ x: branchB.x, y: branchB.y + 420 });
    e.pointerDown(s1);
    e.pointerMove(P({ x: s1.x, y: s1.y + 40 }));
    e.pointerMove(far);
    e.pointerUp(far);
    expect(byText("Branch B").parentId).toBeNull();

    // Drag Leaf B1 from the detached map onto Branch C of Central
    const leafB1 = byText("Leaf B1");
    const branchC = byText("Branch C");
    const s2 = screen({ x: leafB1.x + 10, y: leafB1.y + leafB1.h / 2 });
    const ontoC = screen({ x: branchC.x + 10, y: branchC.y + branchC.h / 2 });
    e.pointerDown(s2);
    e.pointerMove(P({ x: (s2.x + ontoC.x) / 2, y: (s2.y + ontoC.y) / 2 }));
    e.pointerMove(ontoC);
    expect(e.mindDropTarget?.parentId).toBe(branchC.id);
    e.pointerUp(ontoC);

    expect(byText("Leaf B1").parentId).toBe(branchC.id);
    expect(byText("Leaf B1").rootId).toBe(byText("Central").id);
    expect(byText("Deep B").rootId).toBe(byText("Central").id);

    e.undo();
    expect(byText("Leaf B1").parentId).toBe(byText("Branch B").id);
    expect(byText("Leaf B1").rootId).toBe(byText("Branch B").id);
  });

  it("SPEC §15: dragging the root uses faded-in-place preview and translates the whole map on drop", () => {
    const { e, byText, screen } = setup();
    const root0 = byText("Central");
    const b0 = byText("Branch A");
    const start = screen({ x: root0.x + root0.w / 2, y: root0.y + root0.h / 2 });
    const end = screen({ x: root0.x + root0.w / 2 + 160, y: root0.y + root0.h / 2 + 96 });

    e.pointerDown(start);
    e.pointerMove(end);
    expect(e.mindDragGhost?.isRoot).toBe(true);
    expect(e.fadedMindBranchIds?.has(root0.id)).toBe(true);
    expect(e.fadedMindBranchIds?.has(b0.id)).toBe(true);
    e.pointerUp(end);

    expect(e.mindDragGhost).toBeNull();
    const root1 = byText("Central");
    const b1 = byText("Branch A");
    const dx = Math.round(root1.x - root0.x);
    const dy = Math.round(root1.y - root0.y);
    expect(dx).toBeGreaterThan(140);
    expect(dy).toBeGreaterThan(80);
    expect(Math.round(b1.x - b0.x)).toBe(dx);
    expect(Math.round(b1.y - b0.y)).toBe(dy);
  });

  it("SPEC §§35–36: dashed line style and manual branch colour cascade to the whole subtree", () => {
    const { e, byText } = setup();
    const branchA = byText("Branch A");
    const leafA1 = byText("Leaf A1");

    e.scene.setSelection([branchA.id]);
    e.setMindLineStyle("dashed");
    expect(byText("Branch A").lineStyle).toBe("dashed");
    expect(byText("Leaf A1").lineStyle).toBe("dashed");

    e.setMindColour("#8b5cf6");
    expect(byText("Branch A").colour).toBe("#8b5cf6");
    expect(byText("Leaf A1").colour).toBe("#8b5cf6");

    e.setMindLineStyle("solid");
    expect(byText("Branch A").lineStyle).toBe("solid");
    expect(byText("Leaf A1").lineStyle).toBe("solid");
    expect(leafA1.parentId).toBe(branchA.id);
  });

  it("SPEC §37: vertical layout and angular connectors update root and lay out children vertically", () => {
    const { e, byText } = setup();
    const root = byText("Central");
    e.scene.setSelection([root.id]);
    e.setMindLayout("vertical");
    e.setMindConnectorShape("angular");

    const r = byText("Central");
    expect(r.layout).toBe("vertical");
    expect(r.connectorShape).toBe("angular");
    const b0 = byText("Branch A");
    expect(b0.y).toBeGreaterThan(r.y + r.h);
  });

  it("SPEC §38: copy/paste a subtree attaches into selected node or spawns a standalone root", () => {
    const { e, byText, kids } = setup();
    const branchA = byText("Branch A");
    const branchC = byText("Branch C");

    e.scene.setSelection([branchA.id]);
    e.copy();
    e.scene.setSelection([branchC.id]);
    e.paste();
    const cKids = kids(branchC.id);
    expect(cKids.length).toBe(1);
    expect(cKids[0]!.text).toBe("Branch A");
    expect(kids(cKids[0]!.id).length).toBe(2);

    // Paste with no selection -> spawns standalone root map
    e.scene.setSelection([]);
    e.paste();
    const roots = e.scene.ordered().filter((el) => el.type === "mindnode" && !el.parentId);
    expect(roots.length).toBe(2);
  });

  it("SPEC §§40–41: multi-select drag detaches multiple branches into separate standalone roots", () => {
    const { e, byText, screen } = setup();
    const b0 = byText("Branch A");
    const b1 = byText("Branch C");
    e.scene.setSelection([b0.id, b1.id]);

    const start = screen({ x: b0.x + b0.w / 2, y: b0.y + b0.h / 2 });
    const far = screen({ x: b0.x + 600, y: b0.y + 400 });
    e.pointerDown(start);
    e.pointerMove(far);
    expect(e.mindDragGhost?.count).toBe(2);
    expect(e.mindDropTarget).toBeNull();
    e.pointerUp(far);

    const roots = e.scene.ordered().filter((el) => el.type === "mindnode" && !el.parentId);
    expect(roots.length).toBe(3);
  });

  it("Toolbar actions: Bold/Italic persist across layout, Link & Icon work, Delete keeping connections removes the subtree", () => {
    const { e, byText } = setup();
    const root = byText("Central");
    const branchA = byText("Branch A");

    e.scene.setSelection([branchA.id]);
    e.setFont({ bold: true, italic: true });
    expect(byText("Branch A").font.bold).toBe(true);
    expect(byText("Branch A").font.italic).toBe(true);

    e.setLink("https://whimsical.com");
    expect(byText("Branch A").link).toBe("https://whimsical.com");

    e.setMindIcon("star");
    expect(byText("Branch A").icon).toBe("star");

    // SPEC §33: Delete keeping connections removes Branch A and its descendants
    e.mindDeleteKeepChildren();
    expect(e.scene.get(branchA.id)).toBeUndefined();
    expect(e.scene.ordered().some((el) => el.type === "mindnode" && el.text === "Leaf A1")).toBe(false);
    expect(e.scene.ordered().some((el) => el.type === "mindnode" && el.text === "Leaf A2")).toBe(false);
    expect(e.scene.get(root.id)).toBeDefined();
  });
});
