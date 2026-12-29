import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryFs } from "../src/lib/storage/memoryFs";
import { Library, SaveError } from "../src/lib/storage/library";
import { BoardSession } from "../src/lib/storage/session";
import {
  parseBoard,
  serializeBoard,
  sceneFromFile,
  thumbnailHash,
  BoardFormatError,
} from "../src/lib/storage/format";
import { Scene } from "../src/lib/canvas/scene";
import { makeRect } from "../src/lib/canvas/editor";
import type { SceneData } from "../src/lib/canvas/types";

function sceneWith(...texts: string[]): SceneData {
  const s = new Scene();
  s.transact("add", (tx) =>
    texts.forEach((t, i) => tx.add(makeRect({ x: i * 200, y: 0, w: 100, h: 60 }, { text: t }))),
  );
  return s.toJSON();
}

let fs: MemoryFs;
let lib: Library;
beforeEach(async () => {
  fs = new MemoryFs("/AppData");
  lib = await Library.open(fs);
});

describe("board file format", () => {
  it("round-trips and is readable JSON with a version", () => {
    const scene = sceneWith("Hello");
    const text = serializeBoard({ id: "b1", name: "N", createdAt: 0, modifiedAt: 0 }, scene);
    const f = parseBoard(text);
    expect(f.version).toBe(1);
    expect(f.format).toBe("whimsical-clone/board");
    expect(sceneFromFile(f)).toEqual(scene);
    expect(text).toContain('"text": "Hello"');
  });
  it("writes version 1 and migrates a version 1 button style from checked to variant", () => {
    const scene = sceneWith("Hello");
    const text = serializeBoard({ id: "b1", name: "N", createdAt: 0, modifiedAt: 0 }, scene);
    expect(JSON.parse(text).version).toBe(1);

    const v1 = JSON.stringify({
      format: "whimsical-clone/board",
      version: 1,
      id: "b1",
      name: "Legacy",
      createdAt: "2026-12-15T14:00:00.000Z",
      modifiedAt: "2026-12-15T14:00:00.000Z",
      elements: [
        {
          id: "btn-outline",
          type: "wire",
          kind: "button",
          x: 0,
          y: 0,
          w: 88,
          h: 40,
          checked: false,
        },
        {
          id: "btn-solid",
          type: "wire",
          kind: "button",
          x: 0,
          y: 50,
          w: 88,
          h: 40,
          checked: true,
        },
        {
          id: "tabs",
          type: "wire",
          kind: "tabs-mobile",
          x: 0,
          y: 100,
          w: 392,
          h: 56,
        },
      ],
    });
    const migrated = parseBoard(v1);
    expect(migrated.version).toBe(1);
    const byId = Object.fromEntries(migrated.elements.map((e) => [e.id, e]));
    expect((byId["btn-outline"] as { variant?: string }).variant).toBe("outline");
    expect((byId["btn-solid"] as { variant?: string }).variant).toBe("solid");
    expect((byId["tabs"] as { kind?: string }).kind).toBe("tabs-mobile");
  });

  it("rejects damaged, foreign and future files", () => {
    expect(() => parseBoard('{"format":"whimsical-clone/board","version":1,"elem')).toThrow(BoardFormatError);
    expect(() => parseBoard('{"hello":1}')).toThrow(BoardFormatError);
    expect(() =>
      parseBoard('{"format":"whimsical-clone/board","version":99,"id":"x","elements":[]}'),
    ).toThrow(/newer version/);
  });
});

describe("library", () => {
  it("creates boards in the local library and lists them in Recents after a relaunch", async () => {
    const b = await lib.createBoard({ name: "Product ideas" });
    expect(b.path).toBe(`/AppData/library/${b.id}.wcboard`);
    expect(lib.locationOf(b)).toBe("library");
    const lib2 = await Library.open(fs); // "relaunch"
    expect(lib2.recent().map((x) => x.name)).toEqual(["Product ideas"]);
  });

  it("saves, loads, and keeps a local backup", async () => {
    const b = await lib.createBoard();
    await lib.saveBoard(b.id, sceneWith("A", "B"));
    const loaded = await lib.loadBoard(b.id);
    expect(loaded.fromBackup).toBe(false);
    expect(loaded.scene.order).toHaveLength(2);
    expect(fs.files.has(lib.backupPath(b.id))).toBe(true);
  });

  it("an interrupted save keeps the previous valid file", async () => {
    const b = await lib.createBoard();
    await lib.saveBoard(b.id, sceneWith("v1"));
    fs.crashNextWrite(); // the backup write is the first write of the save
    await expect(lib.saveBoard(b.id, sceneWith("v2", "v2"))).rejects.toThrow();
    const loaded = await lib.loadBoard(b.id);
    expect(loaded.scene.order).toHaveLength(1);
    expect((Object.values(loaded.scene.elements)[0] as { text: string }).text).toBe("v1");
    // a crash on the main file write (after the backup) also leaves v1 in place
    const before = fs.files.get(b.path);
    const orig = fs.writeTextAtomic.bind(fs);
    let n = 0;
    vi.spyOn(fs, "writeTextAtomic").mockImplementation(async (p, c) => {
      if (n++ === 1) fs.crashNextWrite();
      return orig(p, c);
    });
    await expect(lib.saveBoard(b.id, sceneWith("v3"))).rejects.toThrow();
    expect(fs.files.get(b.path)).toBe(before);
    expect(() => parseBoard(fs.files.get(b.path)!)).not.toThrow();
    // temp leftovers are cleaned on next launch
    await Library.open(fs);
    expect([...fs.files.keys()].some((k) => k.includes(".wc-tmp-"))).toBe(false);
  });

  it("opens from the backup if the file is damaged", async () => {
    const b = await lib.createBoard();
    await lib.saveBoard(b.id, sceneWith("safe"));
    fs.files.set(b.path, '{"format":"whimsical-clone/board", "ver');
    const loaded = await lib.loadBoard(b.id);
    expect(loaded.fromBackup).toBe(true);
    expect(loaded.problem).toBe("damaged");
    expect((Object.values(loaded.scene.elements)[0] as { text: string }).text).toBe("safe");
  });

  it("Save as… moves the board, keeping id, folder and name", async () => {
    const folder = await lib.createFolder("Clients");
    const b = await lib.createBoard({ name: "Roadmap", folderId: folder.id });
    const scene = sceneWith("x");
    await lib.saveBoard(b.id, scene);
    const old = b.path;
    await lib.saveAs(b.id, "/Volumes/NAS/Boards/Roadmap.wcboard", scene);
    const e = lib.get(b.id)!;
    expect(e).toMatchObject({
      id: b.id,
      name: "Roadmap",
      folderId: folder.id,
      path: "/Volumes/NAS/Boards/Roadmap.wcboard",
    });
    expect(lib.locationOf(e)).toBe("external");
    expect(fs.files.has(old)).toBe(false);
    expect((await lib.loadBoard(b.id)).fromBackup).toBe(false);
  });

  it("Save as… to an unavailable location changes nothing", async () => {
    const b = await lib.createBoard();
    fs.unmount("/Volumes/NAS");
    await expect(lib.saveAs(b.id, "/Volumes/NAS/x.wcboard", sceneWith())).rejects.toThrow(/Unreachable/);
    expect(lib.get(b.id)!.path).toContain("/AppData/library/");
  });

  it("an unmounted NAS shows as unreachable, opens from backup, and saves fail softly", async () => {
    const b = await lib.createBoard({ name: "On NAS" });
    await lib.saveAs(b.id, "/Volumes/NAS/On NAS.wcboard", sceneWith("nas"));
    fs.unmount("/Volumes/NAS");
    await lib.refreshStatus();
    expect(lib.status.get(b.id)).toBe("unreachable");
    expect(lib.recent().map((x) => x.id)).toContain(b.id); // never removed automatically
    const loaded = await lib.loadBoard(b.id);
    expect(loaded.fromBackup).toBe(true);
    expect(loaded.problem).toBe("unreachable");
    const err = await lib.saveBoard(b.id, sceneWith("edited offline")).catch((e) => e);
    expect(err).toBeInstanceOf(SaveError);
    expect((err as SaveError).reason).toBe("unreachable");
    // the edit is in the local backup
    expect(fs.files.get(lib.backupPath(b.id))).toContain("edited offline");
    fs.mount("/Volumes/NAS");
    await lib.saveBoard(b.id, sceneWith("edited offline"));
    expect(fs.files.get("/Volumes/NAS/On NAS.wcboard")).toContain("edited offline");
  });

  it("Relink… points a missing board at a picked file", async () => {
    const b = await lib.createBoard({ name: "Lost" });
    await lib.saveAs(b.id, "/Users/a/Lost.wcboard", sceneWith("lost"));
    await fs.move("/Users/a/Lost.wcboard", "/Users/a/Moved.wcboard");
    await lib.refreshStatus();
    expect(lib.status.get(b.id)).toBe("missing");
    await lib.relink(b.id, "/Users/a/Moved.wcboard");
    expect(lib.get(b.id)!.path).toBe("/Users/a/Moved.wcboard");
    expect(lib.status.get(b.id)).toBe("ok");
  });

  it("folders, rename, trash, restore, delete forever, duplicate, export, import", async () => {
    const f = await lib.createFolder("Product");
    const b = await lib.createBoard({ name: "A" });
    await lib.moveToFolder(b.id, f.id);
    expect(lib.inFolder(f.id).map((x) => x.id)).toEqual([b.id]);
    await lib.rename(b.id, "Alpha");
    expect(parseBoard(fs.files.get(b.path)!).name).toBe("Alpha");
    await lib.renameFolder(f.id, "Products");
    const d = await lib.duplicate(b.id);
    expect(d.name).toBe("Alpha copy");
    expect(d.folderId).toBe(f.id);
    await lib.exportBoard(b.id, "/Users/a/Desktop/Alpha.wcboard");
    const imported = await lib.importBoard("/Users/a/Desktop/Alpha.wcboard");
    expect(imported.id).not.toBe(b.id);
    expect(imported.name).toBe("Alpha");
    await lib.trash(b.id);
    expect(lib.recent().map((x) => x.id)).not.toContain(b.id);
    expect(lib.trashed().map((x) => x.id)).toEqual([b.id]);
    await lib.restore(b.id);
    await lib.deleteFolder(f.id);
    expect(lib.get(b.id)!.folderId).toBeNull();
    await lib.deleteForever(b.id);
    expect(lib.get(b.id)).toBeUndefined();
    expect(fs.files.has(b.path)).toBe(false);
  });

  it("search finds a board by name (and text inside) in under 100 ms with 500 boards", async () => {
    for (let i = 0; i < 500; i++) {
      lib.boards.push({
        id: "b" + i,
        name: `Board ${i} ${i % 10 === 0 ? "roadmap" : "notes"}`,
        folderId: null,
        path: `/AppData/library/b${i}.wcboard`,
        thumbnail: null,
        thumbHash: null,
        contentHash: null,
        createdAt: i,
        modifiedAt: i,
        lastOpenedAt: i,
        trashedAt: null,
        searchText: i === 321 ? "quarterly okr kickoff" : "lorem ipsum ".repeat(50),
      });
    }
    const t0 = performance.now();
    const byName = lib.search("Board 42 notes");
    const byText = lib.search("okr");
    const all = lib.search("roadmap");
    const ms = performance.now() - t0;
    expect(byName[0]!.name).toBe("Board 42 notes");
    expect(byText.map((b) => b.id)).toEqual(["b321"]);
    expect(all).toHaveLength(50);
    expect(ms).toBeLessThan(100);
  });
});

describe("board session (autosave + thumbnails)", () => {
  it("autosaves after edits, and renders thumbnails only when content changed", async () => {
    vi.useFakeTimers();
    try {
      const b = await lib.createBoard();
      const scene = new Scene();
      const render = vi.fn(async () => "PNGDATA");
      const s = new BoardSession(lib, b.id, scene, { autosaveMs: 100, thumbnailMs: 1000, render });
      scene.transact("add", (tx) => tx.add(makeRect({ x: 0, y: 0, w: 10, h: 10 })));
      await vi.advanceTimersByTimeAsync(150);
      expect(s.state).toBe("saved");
      expect(parseBoard(fs.files.get(b.path)!).elements).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1100);
      expect(render).toHaveBeenCalledTimes(1);
      expect(lib.get(b.id)!.thumbHash).toBe(thumbnailHash(scene.data));
      // a selection-only change: no save, no thumbnail
      scene.setSelection(scene.data.order);
      await vi.advanceTimersByTimeAsync(2000);
      expect(render).toHaveBeenCalledTimes(1);
      // undo back to the same content after an edit: content hash unchanged → no new thumbnail
      scene.transact("move", (tx) => tx.update(scene.data.order[0]!, { x: 50 }));
      scene.undo();
      await vi.advanceTimersByTimeAsync(2000);
      expect(render).toHaveBeenCalledTimes(1);
      scene.transact("move", (tx) => tx.update(scene.data.order[0]!, { x: 80 }));
      await s.close();
      expect(render).toHaveBeenCalledTimes(2);
      expect(fs.files.get(`/AppData/thumbnails/${b.id}.png`)).toBe("PNGDATA");
    } finally {
      vi.useRealTimers();
    }
  });

  it("goes offline when the NAS disappears, retries, and catches up when it is back", async () => {
    vi.useFakeTimers();
    try {
      const b = await lib.createBoard();
      await lib.saveAs(b.id, "/Volumes/NAS/b.wcboard", sceneWith());
      const scene = new Scene(sceneWith());
      const s = new BoardSession(lib, b.id, scene, { autosaveMs: 50, retryMs: 500 });
      fs.unmount("/Volumes/NAS");
      scene.transact("add", (tx) =>
        tx.add(makeRect({ x: 0, y: 0, w: 10, h: 10 }, { text: "while offline" })),
      );
      await vi.advanceTimersByTimeAsync(100);
      expect(s.state).toBe("offline");
      expect(s.statusText).toBe("Not saved: location unavailable");
      fs.mount("/Volumes/NAS");
      await vi.advanceTimersByTimeAsync(600);
      expect(s.state).toBe("saved");
      expect(fs.files.get("/Volumes/NAS/b.wcboard")).toContain("while offline");
    } finally {
      vi.useRealTimers();
    }
  });
});
