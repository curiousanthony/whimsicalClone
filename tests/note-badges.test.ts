import { describe, expect, it } from "vitest";
import { Editor, makeRect } from "../src/lib/canvas/editor";
import { makeConnector } from "../src/lib/canvas/elements";
import { addNote, makeNote } from "../src/lib/canvas/notes";
import { NOTE_BADGE_MIN_ZOOM, noteBadge } from "../src/lib/canvas/renderer";
import { buildCommands } from "../src/lib/canvas/commands";

describe("note badge hit-testing, cursor, and ⌘⇧M", () => {
  it("hit-tests the badge corner without intercepting the element body, and hides below 30% zoom", () => {
    const ed = new Editor();
    const shape = makeRect({ x: 100, y: 100, w: 180, h: 90 }, { text: "A" });
    ed.scene.transact("add", (tx) => tx.add(shape));
    addNote(ed.scene, shape.id, "# Hello");

    const b = noteBadge(ed.camera, shape);
    expect(ed.noteBadgeAt(b)).toBe(shape.id);
    // Element centre is not the badge
    expect(ed.noteBadgeAt({ x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 })).toBeNull();

    // Hover sets hoverNoteBadgeId and pointer cursor
    ed.pointerMove({
      x: b.x,
      y: b.y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    expect(ed.hoverNoteBadgeId).toBe(shape.id);
    expect(ed.cursor).toBe("pointer");

    ed.pointerMove({
      x: 190,
      y: 145,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    expect(ed.hoverNoteBadgeId).toBeNull();
    expect(ed.cursor).toBe("default");

    // Below 30% zoom, badges are hidden and not hit-tested
    ed.setCamera({ zoom: NOTE_BADGE_MIN_ZOOM - 0.05, ox: 0, oy: 0 });
    const bLow = noteBadge(ed.camera, shape);
    expect(ed.noteBadgeAt(bLow)).toBeNull();
  });

  it("openOrCreateNote creates/opens for shapes, opens standalone notes, and ignores connectors", () => {
    const ed = new Editor();
    const shape = makeRect({ x: 0, y: 0, w: 120, h: 60 }, { text: "S" });
    const card = makeNote({ x: 200, y: 0 }, "# Card");
    const conn = makeConnector(
      { id: null, side: null, x: 0, y: 100 },
      { id: null, side: null, x: 80, y: 100 },
    );
    ed.scene.transact("add", (tx) => {
      tx.add(shape);
      tx.add(card);
      tx.add(conn);
    });

    ed.scene.setSelection([conn.id]);
    expect(ed.openOrCreateNote()).toBe(false);
    expect(ed.openNoteId).toBeNull();

    ed.scene.setSelection([shape.id]);
    expect(ed.openOrCreateNote()).toBe(true);
    expect(ed.openNoteId).toBe(shape.id);
    expect(ed.scene.get(shape.id)!.note).toEqual({ markdown: "", pinned: false });

    ed.scene.setSelection([card.id]);
    expect(ed.openOrCreateNote()).toBe(true);
    expect(ed.openNoteId).toBe(card.id);
  });

  it("lists Add / open note in keyboard commands under Edit", () => {
    const ed = new Editor(undefined, { mac: true });
    const cmd = buildCommands(ed).find((c) => c.id === "open-note");
    expect(cmd).toBeDefined();
    expect(cmd!.group).toBe("Edit");
    expect(cmd!.keys).toBe("⇧⌘M");
  });

  it("opens freshly placed standalone note in panel and keeps panel consistent across attach and detach", () => {
    const ed = new Editor();
    const shape = makeRect({ x: 300, y: 100, w: 180, h: 90 }, { text: "Target" });
    ed.scene.transact("add", (tx) => tx.add(shape));

    // Place a standalone note with the Note tool -> opens immediately in panel
    ed.setTool("note");
    const ev = (x: number, y: number) => ({
      x,
      y,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    });
    ed.pointerDown(ev(50, 100));
    ed.pointerUp(ev(50, 100));
    const placedId = [...ed.scene.selection][0]!;
    expect(ed.scene.get(placedId)?.type).toBe("note");
    expect(ed.openNoteId).toBe(placedId);

    // Drag the standalone note onto the shape -> panel follows onto the shape
    ed.pointerDown(ev(80, 120));
    ed.pointerMove(ev(360, 140));
    ed.pointerUp(ev(360, 140));
    expect(ed.scene.get(placedId)).toBeUndefined();
    expect(ed.scene.get(shape.id)?.note).toBeDefined();
    expect(ed.openNoteId).toBe(shape.id);

    // Detach note while open -> panel follows onto the new standalone card
    ed.scene.setSelection([shape.id]);
    const detachedId = ed.detachSelectedNote();
    expect(detachedId).toBeTruthy();
    expect(ed.openNoteId).toBe(detachedId);
  });
});
