import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { worldToScreen } from "../src/lib/canvas/camera";
import { parseBoard, sceneFromFile, serializeBoard } from "../src/lib/storage/format";
import { rectsIntersect } from "../src/lib/canvas/geometry";
import type { MindNodeElement } from "../src/lib/canvas/types";

const P = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});
const key = (
  k: string,
  o: Partial<{ metaKey: boolean; shiftKey: boolean; altKey: boolean; ctrlKey: boolean }> = {},
) => ({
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
const nodes = (e: Editor) => e.scene.ordered().filter((x): x is MindNodeElement => x.type === "mindnode");
const sel = (e: Editor) => e.scene.get([...e.scene.selection][0]!) as MindNodeElement;
/** Types `t` into the node being edited and presses a key in the overlay. */
function type(e: Editor, t: string, then?: string, o = {}) {
  e.setEditText(t);
  if (then) {
    if (!e.editKey(key(then, o))) e.stopEditing();
  }
}

function build(e: Editor) {
  e.keyDown(key("m"));
  e.pointerDown(P(200, 400));
  e.pointerUp(P(200, 400));
  expect(e.editingId).not.toBeNull();
  type(e, "Formation Qualiopi", "Tab");
  const branches = ["Before", "During", "After", "Admin"];
  branches.forEach((b, bi) => {
    type(e, b, "Tab");
    for (let i = 0; i < 3; i++) type(e, `${b} ${i + 1}`, i < 2 ? "Enter" : undefined);
    if (i_last(bi, branches)) return;
    e.stopEditing();
    // back to the main branch node, enter edit, then Enter adds a sibling
    e.keyDown(key("ArrowLeft"));
    e.keyDown(key("Enter"));
    e.editKey(key("Enter"));
  });
  e.stopEditing();
}
const i_last = (i: number, a: unknown[]) => i === a.length - 1;

describe("mind maps (spec §1.5)", () => {
  it("builds a 3-level, 17+ node map from the keyboard alone, tidy (no overlaps)", () => {
    const e = setup();
    build(e);
    const ns = nodes(e);
    expect(ns.length).toBe(17);
    const root = ns.find((n) => !n.parentId)!;
    expect(root.text).toBe("Formation Qualiopi");
    expect(ns.filter((n) => n.parentId === root.id).map((n) => n.text)).toEqual([
      "Before",
      "During",
      "After",
      "Admin",
    ]);
    // add three more under "After" to reach 20
    const after = ns.find((n) => n.text === "After 3")!;
    e.scene.setSelection([after.id]);
    for (let i = 4; i <= 6; i++) {
      e.keyDown(key("Enter"));
      e.editKey(key("Enter"));
      type(e, "After " + i);
      e.stopEditing();
    }
    const all = nodes(e);
    expect(all).toHaveLength(20);
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) expect(rectsIntersect(all[i]!, all[j]!)).toBe(false);
    // children sit right of their parent, branch colours differ per main branch
    for (const n of all.filter((x) => x.parentId)) expect(n.x).toBeGreaterThan(e.scene.get(n.parentId!)!.x);
    const colours = new Set(all.filter((n) => n.parentId === root.id).map((n) => n.colour));
    expect(colours.size).toBe(4);
  });

  it("↩ sibling, ⌘↩ sibling above, ⌥↩ parent, Tab child, arrows navigate", () => {
    const e = setup();
    e.keyDown(key("m"));
    e.pointerDown(P(200, 400));
    e.pointerUp(P(200, 400));
    type(e, "Root", "Tab");
    type(e, "B", "Enter", { metaKey: true }); // sibling above B
    type(e, "A");
    e.stopEditing();
    const root = nodes(e).find((n) => !n.parentId)!;
    const kids = nodes(e)
      .filter((n) => n.parentId === root.id)
      .sort((a, b) => a.y - b.y);
    expect(kids.map((k) => k.text)).toEqual(["A", "B"]);
    e.keyDown(key("ArrowDown"));
    expect(sel(e).text).toBe("B");
    e.keyDown(key("ArrowLeft"));
    expect(sel(e).text).toBe("Root");
    e.keyDown(key("ArrowRight"));
    expect(sel(e).text).toBe("A");
    // ⌥↩ inserts a parent between A and Root
    e.keyDown(key("Enter", { altKey: true }));
    type(e, "Group");
    e.stopEditing();
    const a = nodes(e).find((n) => n.text === "A")!;
    expect(e.scene.get(a.parentId!)).toMatchObject({ text: "Group", parentId: root.id });
  });

  it("typing on a selected node does not edit it (SPEC §27); empty new nodes disappear", () => {
    const e = setup();
    e.keyDown(key("m"));
    e.pointerDown(P(200, 400));
    e.pointerUp(P(200, 400));
    type(e, "Root", "Tab");
    e.stopEditing(); // empty child is removed, root reselected
    expect(nodes(e)).toHaveLength(1);
    expect(sel(e).text).toBe("Root");
    e.keyDown(key("Z", { shiftKey: true }));
    expect(e.editingId).toBeNull();
    expect(sel(e).text).toBe("Root");
    e.keyDown(key("Enter"));
    expect(e.editingId).toBe(sel(e).id);
    type(e, "Zen");
    e.stopEditing();
    expect(sel(e).text).toBe("Zen");
  });

  it("⌘/ collapses and expands; collapsed branches are hidden and not hit", () => {
    const e = setup();
    build(e);
    const before = nodes(e).find((n) => n.text === "Before")!;
    e.scene.setSelection([before.id]);
    e.keyDown(key("/", { metaKey: true }));
    const hidden = nodes(e).filter((n) => n.hidden);
    expect(hidden.map((n) => n.text).sort()).toEqual(["Before 1", "Before 2", "Before 3"]);
    expect((e.scene.get(before.id) as MindNodeElement).collapsed).toBe(true);
    e.keyDown(key("/", { metaKey: true }));
    expect(nodes(e).filter((n) => n.hidden)).toHaveLength(0);
  });

  it("branches leave from just after the parent's label at mid-height, never from inside it", () => {
    const e = setup();
    build(e);
    for (const n of nodes(e)) {
      if (!n.parentId) continue;
      const parent = e.scene.get(n.parentId) as MindNodeElement;
      expect(n.anchor!.x).toBe(parent.x + parent.w);
      expect(n.anchor!.y).toBeCloseTo(parent.y + parent.h / 2, 5);
      expect(n.x).toBeGreaterThan(n.anchor!.x);
    }
    const before = nodes(e).find((n) => n.text === "Before")!;
    e.scene.setSelection([before.id]);
    e.keyDown(key("/", { metaKey: true }));
    expect((e.scene.get(before.id) as MindNodeElement).hiddenCount).toBe(3);
  });

  it("⌃⌘] indents under the sibling above, ⌃⌘[ outdents", () => {
    const e = setup();
    build(e);
    const d2 = nodes(e).find((n) => n.text === "During 2")!;
    const d1 = nodes(e).find((n) => n.text === "During 1")!;
    e.scene.setSelection([d2.id]);
    e.keyDown(key("]", { metaKey: true, ctrlKey: true }));
    expect((e.scene.get(d2.id) as MindNodeElement).parentId).toBe(d1.id);
    e.keyDown(key("[", { metaKey: true, ctrlKey: true }));
    expect((e.scene.get(d2.id) as MindNodeElement).parentId).toBe(d1.parentId);
  });

  it("dragging the root moves the whole map; deleting a branch deletes its nodes", () => {
    const e = setup();
    build(e);
    const root = nodes(e).find((n) => !n.parentId)!;
    const leaf = nodes(e).find((n) => n.text === "Admin 3")!;
    e.escape();
    const s = worldToScreen(e.camera, { x: root.x + 10, y: root.y + 10 });
    e.pointerDown(P(s.x, s.y));
    e.pointerMove(P(s.x + 50, s.y + 30));
    e.pointerMove(P(s.x + 100, s.y + 60));
    e.pointerUp(P(s.x + 100, s.y + 60));
    const moved = e.scene.get(root.id)!.x - root.x;
    expect(moved).toBeGreaterThan(80);
    expect(e.scene.get(leaf.id)!.x - leaf.x).toBeCloseTo(moved, 5);
    const admin = nodes(e).find((n) => n.text === "Admin")!;
    e.scene.setSelection([admin.id]);
    e.deleteSelection();
    expect(nodes(e).some((n) => n.text.startsWith("Admin"))).toBe(false);
    expect(sel(e).id).toBe(root.id);
    e.undo();
    expect(nodes(e)).toHaveLength(17);
  });

  it("dragging a branch onto another node moves it there", () => {
    const e = setup();
    build(e);
    const a1 = nodes(e).find((n) => n.text === "After 1")!;
    const before = nodes(e).find((n) => n.text === "Before")!;
    e.escape();
    const s = worldToScreen(e.camera, { x: a1.x + 5, y: a1.y + 5 });
    const t = worldToScreen(e.camera, { x: before.x + 10, y: before.y + before.h / 2 });
    e.pointerDown(P(s.x, s.y));
    e.pointerMove(P((s.x + t.x) / 2, (s.y + t.y) / 2));
    e.pointerMove(P(t.x, t.y));
    expect(e.targetId).toBe(before.id);
    e.pointerUp(P(t.x, t.y));
    expect((e.scene.get(a1.id) as MindNodeElement).parentId).toBe(before.id);
    expect(e.scene.get(a1.id)!.x).toBeGreaterThan(before.x + before.w);
  });

  it("save and reload keeps structure, collapse state and layout", () => {
    const e = setup();
    build(e);
    const during = nodes(e).find((n) => n.text === "During")!;
    e.scene.setSelection([during.id]);
    e.keyDown(key("/", { metaKey: true }));
    const text = serializeBoard({ id: "b", name: "m", createdAt: 0, modifiedAt: 0 }, e.scene.toJSON());
    const back = new Scene(sceneFromFile(parseBoard(text)));
    const a = e.scene.ordered();
    const b = back.ordered();
    expect(b).toEqual(a);
  });
});
