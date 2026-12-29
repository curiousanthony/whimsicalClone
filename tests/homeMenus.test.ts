import { beforeEach, describe, expect, it } from "vitest";
import { MemoryFs } from "../src/lib/storage/memoryFs";
import { Library } from "../src/lib/storage/library";
import { Scene } from "../src/lib/canvas/scene";
import { makeRect } from "../src/lib/canvas/editor";
import type { SceneData } from "../src/lib/canvas/types";
import { nextUiZoom, uiZoomKey } from "../src/lib/uiZoom";

function sceneWith(text: string): SceneData {
  const s = new Scene();
  s.transact("add", (tx) => tx.add(makeRect({ x: 0, y: 0, w: 100, h: 60 }, { text })));
  return s.toJSON();
}

let fs: MemoryFs;
let lib: Library;
beforeEach(async () => {
  fs = new MemoryFs("/AppData");
  lib = await Library.open(fs);
});

async function newBoard() {
  const e = await lib.createBoard({});
  await lib.markNewBoard(e.id);
  return e;
}

describe("discarding untouched new boards", () => {
  it("deletes an untouched empty new board for good, leaving no file, backup, thumbnail or index entry", async () => {
    const e = await newBoard();
    await lib.setThumbnail(e.id, "AAAA", "h");
    expect(await lib.discardIfUntouched(e.id)).toBe(true);
    expect(lib.boards).toHaveLength(0);
    expect(lib.trashed()).toHaveLength(0);
    const leftovers = [...fs.files.keys()].filter((k) => k.includes(e.id));
    expect(leftovers).toEqual([]);
    for (const p of ["/AppData/index.json", "/AppData/index.json.bak"]) {
      expect(fs.files.get(p) ?? "").not.toContain(e.id);
    }
    const again = await Library.open(fs);
    expect(again.boards).toHaveLength(0);
  });

  it("keeps a new board that has content", async () => {
    const e = await newBoard();
    await lib.saveBoard(e.id, sceneWith("hello"));
    expect(await lib.discardIfUntouched(e.id)).toBe(false);
    expect(lib.get(e.id)).toBeDefined();
  });

  it("keeps a new board whose content was added and then deleted", async () => {
    const e = await newBoard();
    await lib.saveBoard(e.id, sceneWith("hello"));
    lib.keepBoard(e.id); // the app marks the board kept on its first content change
    await lib.saveBoard(e.id, { elements: {}, order: [] });
    expect(await lib.discardIfUntouched(e.id)).toBe(false);
    expect(lib.get(e.id)).toBeDefined();
  });

  it("keeps a renamed, moved or saved-elsewhere empty new board", async () => {
    const a = await newBoard();
    await lib.rename(a.id, "Plans");
    expect(await lib.discardIfUntouched(a.id)).toBe(false);

    const f = await lib.createFolder("Folder");
    const b = await newBoard();
    await lib.moveToFolder(b.id, f.id);
    expect(await lib.discardIfUntouched(b.id)).toBe(false);

    const c = await newBoard();
    await lib.saveAs(c.id, "/Volumes/NAS/c.wcboard", { elements: {}, order: [] });
    expect(await lib.discardIfUntouched(c.id)).toBe(false);
    expect(lib.boards).toHaveLength(3);
  });

  it("never discards boards that were not made with New board", async () => {
    const e = await lib.createBoard({ name: "Untitled board" });
    expect(await lib.discardIfUntouched(e.id)).toBe(false);
    expect(lib.get(e.id)).toBeDefined();
  });

  it("cleans up an untouched empty new board left by a crash, on the next launch", async () => {
    const e = await newBoard();
    const kept = await lib.createBoard({ name: "Real" });
    const relaunched = await Library.open(fs);
    expect(relaunched.get(e.id)).toBeUndefined();
    expect(relaunched.get(kept.id)).toBeDefined();
  });

  it("does not clean up on launch a new board that was edited", async () => {
    const e = await newBoard();
    lib.keepBoard(e.id);
    await lib.saveBoard(e.id, sceneWith("x"));
    await lib.saveBoard(e.id, { elements: {}, order: [] });
    const relaunched = await Library.open(fs);
    expect(relaunched.get(e.id)).toBeDefined();
  });
});

describe("UI zoom", () => {
  it("steps between 50% and 200% and resets to 100%", () => {
    expect(nextUiZoom(1, 1)).toBe(1.1);
    expect(nextUiZoom(1.1, 1)).toBe(1.25);
    expect(nextUiZoom(1, -1)).toBe(0.9);
    expect(nextUiZoom(2, 1)).toBe(2);
    expect(nextUiZoom(0.5, -1)).toBe(0.5);
    expect(nextUiZoom(1.5, 0)).toBe(1);
  });

  it("maps ⌘+ ⌘= ⌘− ⌘0 to UI zoom and leaves plain = − 0 to the canvas", () => {
    const k = (key: string, mods: Partial<KeyboardEvent> = {}) =>
      uiZoomKey({ key, code: "", metaKey: false, ctrlKey: false, altKey: false, ...mods });
    expect(k("=", { metaKey: true })).toBe(1);
    expect(k("+", { metaKey: true })).toBe(1);
    expect(k("-", { metaKey: true })).toBe(-1);
    expect(k("0", { metaKey: true })).toBe(0);
    expect(k("=")).toBeNull();
    expect(k("-")).toBeNull();
    expect(k("0")).toBeNull();
    expect(k("=", { metaKey: true, altKey: true })).toBeNull();
  });
});
