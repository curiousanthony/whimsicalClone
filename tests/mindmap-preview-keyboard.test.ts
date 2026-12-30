import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import type { MindNodeElement } from "../src/lib/canvas/types";

const pt = (x: number, y: number) => ({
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
  extra: Partial<{ shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {},
) => ({
  key: k,
  shiftKey: false,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...extra,
});

function setup() {
  const e = new Editor(new Scene(), { mac: true });
  e.setCamera({ zoom: 1, ox: 0, oy: 0 });
  e.setViewport(1280, 800);
  return e;
}

describe("Mind map placement preview and keyboard traversal", () => {
  it("shows a 'Mind map' head ghost following the cursor before placement", () => {
    const e = setup();
    e.keyDown(key("m"));
    e.pointerMove(pt(400, 300));
    const ghost = e.placementGhost();
    expect(ghost).not.toBeNull();
    expect(ghost!.type).toBe("mindnode");
    expect((ghost as MindNodeElement).text).toBe("Mind map");
  });

  it("Enter on selected node edits it; Enter while editing creates sibling; Tab creates child; Shift+Tab selects parent; double Esc deselects", () => {
    const e = setup();
    e.keyDown(key("m"));
    e.pointerDown(pt(200, 400));
    e.pointerUp(pt(200, 400));
    const rootId = e.editingId!;
    e.setEditText("Root");

    // Tab while editing -> creates child
    expect(e.editKey(key("Tab"))).toBe(true);
    const child1Id = e.editingId!;
    expect(child1Id).not.toBe(rootId);
    e.setEditText("Child 1");

    // Enter while editing -> creates sibling
    expect(e.editKey(key("Enter"))).toBe(true);
    const child2Id = e.editingId!;
    expect(child2Id).not.toBe(child1Id);
    e.setEditText("Child 2");

    // Shift+Enter while editing -> returns false so textarea inserts line break
    expect(e.editKey(key("Enter", { shiftKey: true }))).toBe(false);

    // Shift+Tab while editing -> commits edit and selects parent (Root)
    expect(e.editKey(key("Tab", { shiftKey: true }))).toBe(true);
    expect(e.editingId).toBeNull();
    expect([...e.scene.selection]).toEqual([rootId]);

    // ArrowRight -> selects first child (Child 1)
    e.keyDown(key("ArrowRight"));
    expect([...e.scene.selection]).toEqual([child1Id]);

    // ArrowDown -> selects sibling (Child 2)
    e.keyDown(key("ArrowDown"));
    expect([...e.scene.selection]).toEqual([child2Id]);

    // ArrowUp -> selects sibling (Child 1)
    e.keyDown(key("ArrowUp"));
    expect([...e.scene.selection]).toEqual([child1Id]);

    // Shift+Tab while selected -> selects parent (Root)
    e.keyDown(key("Tab", { shiftKey: true }));
    expect([...e.scene.selection]).toEqual([rootId]);

    // Enter on selected node -> enters edit mode (does NOT add sibling)
    const countBefore = e.scene.ordered().length;
    e.keyDown(key("Enter"));
    expect(e.editingId).toBe(rootId);
    expect(e.scene.ordered().length).toBe(countBefore);

    // First Esc exits editing (keeps selection), second Esc deselects
    e.stopEditing();
    expect(e.editingId).toBeNull();
    expect([...e.scene.selection]).toEqual([rootId]);
    e.keyDown(key("Escape"));
    expect(e.scene.selection.size).toBe(0);
  });
});
