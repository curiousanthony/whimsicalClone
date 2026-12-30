import { describe, expect, it } from "vitest";
import { Scene } from "../src/lib/canvas/scene";
import { makeRect, cloneElements } from "../src/lib/canvas/editor";
import { makeConnector, makeSection, normalizeElement } from "../src/lib/canvas/elements";
import {
  addNote,
  appendNoteMarkdown,
  attachNote,
  canHoldNote,
  deleteNote,
  detachNote,
  makeNote,
  noteMarkdownOf,
  noteSearchText,
  noteTitle,
  setNoteMarkdown,
} from "../src/lib/canvas/notes";
import { noteBadge, linkBadge } from "../src/lib/canvas/renderer";
import { parseBoard, sceneFromFile, searchTextOf, serializeBoard } from "../src/lib/storage/format";
import type { BoardElement, NoteElement } from "../src/lib/canvas/types";

const meta = { id: "b1", name: "Notes", createdAt: 0, modifiedAt: 0 };
const cam = { zoom: 1, ox: 0, oy: 0 };

function board() {
  const s = new Scene();
  const a = makeRect({ x: 0, y: 0, w: 160, h: 80 }, { text: "Player Types" });
  const b = makeRect({ x: 300, y: 0, w: 160, h: 80 }, { text: "Core Drives" });
  s.transact("add", (tx) => {
    tx.add(a);
    tx.add(b);
  });
  return { s, a, b };
}

describe("notes file format", () => {
  it("round-trips an attached note and a standalone note, keeping version 1", () => {
    const { s, a } = board();
    addNote(s, a.id, "# Five Player Types\n\n- **Players** like to win\n\n> [!TIP]\n> Try it");
    const card = makeNote({ x: 40, y: 200 }, "# Reading list\n\nOctalysis book");
    s.transact("add note", (tx) => tx.add(card));
    const text = serializeBoard(meta, s.toJSON());
    const file = JSON.parse(text);
    expect(file.version).toBe(1);
    const saved = file.elements.find((e: BoardElement) => e.id === a.id);
    expect(saved.note).toEqual({
      markdown: "# Five Player Types\n\n- **Players** like to win\n\n> [!TIP]\n> Try it",
      pinned: false,
    });
    const again = new Scene(sceneFromFile(parseBoard(text)));
    expect(again.get(a.id)).toEqual(s.get(a.id));
    const n = again.get(card.id) as NoteElement;
    expect(n.type).toBe("note");
    expect(n.markdown).toBe("# Reading list\n\nOctalysis book");
    expect(n.preview).toBe("title");
    for (const k of ["x", "y", "w", "h", "groupIds", "style"] as const) expect(n[k]).toBeDefined();
    expect(Array.isArray(n.groupIds)).toBe(true);
    expect(typeof n.style.fill).toBe("string");
  });

  it("keeps notes when an older reader writes the file back (unknown fields and types survive)", () => {
    // v0.1.4–v0.1.8 parseBoard: any string type, dropped only without id/type or finite x/y/w/h.
    const card = makeNote({ x: 10, y: 10 }, "# Kept");
    const shape = {
      ...makeRect({ x: 0, y: 0, w: 100, h: 60 }),
      note: { markdown: "attached", pinned: false },
    };
    const raw = {
      format: "whimsical-clone/board",
      version: 1,
      id: "b-old",
      name: "Old",
      createdAt: "2026-12-01T00:00:00.000Z",
      modifiedAt: "2026-12-01T00:00:00.000Z",
      elements: [shape, card],
    };
    const olderParse = (text: string) => {
      const f = JSON.parse(text);
      return {
        ...f,
        elements: f.elements.filter(
          (e: BoardElement) =>
            !!e &&
            typeof e === "object" &&
            typeof e.id === "string" &&
            typeof e.type === "string" &&
            [e.x, e.y, e.w, e.h].every(Number.isFinite),
        ),
      };
    };
    const back = olderParse(JSON.stringify(olderParse(JSON.stringify(raw))));
    expect(back.elements).toEqual([shape, card]);
    const now = sceneFromFile(parseBoard(JSON.stringify(back)));
    expect((now.elements[shape.id] as BoardElement).note?.markdown).toBe("attached");
    expect((now.elements[card.id] as NoteElement).markdown).toBe("# Kept");
  });

  it("fills missing base fields on a hand-written standalone note so it can be drawn", () => {
    const raw = {
      id: "n1",
      type: "note",
      x: 0,
      y: 0,
      w: 200,
      h: 48,
      markdown: "# Hi",
    } as unknown as BoardElement;
    const n = normalizeElement(raw) as NoteElement;
    expect(n.style).toBeTruthy();
    expect(n.groupIds).toEqual([]);
    expect(n.locked).toBe(false);
    const scene = new Scene({ elements: { n1: raw }, order: ["n1"] });
    expect((scene.get("n1") as NoteElement).style.stroke).toBeTruthy();
  });

  it("drops a note stored on a connector and repairs a malformed attached note", () => {
    const c = makeConnector({ id: null, side: null, x: 0, y: 0 }, { id: null, side: null, x: 40, y: 0 });
    const withNote = { ...c, note: { markdown: "nope" } } as BoardElement;
    expect((normalizeElement(withNote) as { note?: unknown }).note).toBeUndefined();
    const bad = {
      ...makeRect({ x: 0, y: 0, w: 10, h: 10 }),
      note: { markdown: 3 },
    } as unknown as BoardElement;
    expect(normalizeElement(bad).note).toBeUndefined();
    const str = { ...makeRect({ x: 0, y: 0, w: 10, h: 10 }), note: "plain" } as unknown as BoardElement;
    expect(normalizeElement(str).note).toEqual({ markdown: "plain" });
  });

  it("boards without notes are unchanged", () => {
    const { s, a } = board();
    const text = serializeBoard(meta, s.toJSON());
    expect(text).not.toContain('"note"');
    expect(sceneFromFile(parseBoard(text)).elements[a.id]).toEqual(s.get(a.id));
  });
});

describe("note edits and undo", () => {
  it("edits an attached note and undoes and redoes it", () => {
    const { s, a } = board();
    expect(addNote(s, a.id, "first")).toBe(true);
    expect(setNoteMarkdown(s, a.id, "first\n\nsecond")).toBe(true);
    expect(noteMarkdownOf(s.get(a.id))).toBe("first\n\nsecond");
    s.undo();
    expect(noteMarkdownOf(s.get(a.id))).toBe("first");
    s.undo();
    expect(s.get(a.id)!.note).toBeUndefined();
    s.redo();
    s.redo();
    expect(noteMarkdownOf(s.get(a.id))).toBe("first\n\nsecond");
  });

  it("edits a standalone note's markdown", () => {
    const s = new Scene();
    const n = makeNote({ x: 0, y: 0 }, "# A");
    s.transact("add", (tx) => tx.add(n));
    setNoteMarkdown(s, n.id, "# B");
    expect((s.get(n.id) as NoteElement).markdown).toBe("# B");
    s.undo();
    expect((s.get(n.id) as NoteElement).markdown).toBe("# A");
  });

  it("clearing an attached note removes it, and connectors refuse notes", () => {
    const { s, a } = board();
    addNote(s, a.id, "keep");
    setNoteMarkdown(s, a.id, "   ");
    expect(s.get(a.id)!.note).toBeUndefined();
    s.undo();
    expect(noteMarkdownOf(s.get(a.id))).toBe("keep");
    const c = makeConnector({ id: null, side: null, x: 0, y: 0 }, { id: null, side: null, x: 10, y: 10 });
    s.transact("c", (tx) => tx.add(c));
    expect(canHoldNote(s.get(c.id))).toBe(false);
    expect(addNote(s, c.id, "x")).toBe(false);
    expect(setNoteMarkdown(s, c.id, "x")).toBe(false);
  });

  it("duplicating an element copies its note", () => {
    const { s, a } = board();
    addNote(s, a.id, "copied note");
    const copy = cloneElements([s.get(a.id)!], 20, 20)[0]!;
    expect(copy.note?.markdown).toBe("copied note");
    expect(copy.id).not.toBe(a.id);
  });
});

describe("attach and detach", () => {
  it("attaches a standalone note to an element without a note, in one undo step", () => {
    const { s, a } = board();
    const n = makeNote({ x: 0, y: 300 }, "# Idea\n\nDetails");
    s.transact("add", (tx) => tx.add(n));
    expect(attachNote(s, n.id, a.id)).toBe("attached");
    expect(s.get(n.id)).toBeUndefined();
    expect(s.get(a.id)!.note).toEqual({ markdown: "# Idea\n\nDetails", pinned: false });
    s.undo();
    expect((s.get(n.id) as NoteElement).markdown).toBe("# Idea\n\nDetails");
    expect(s.get(a.id)!.note).toBeUndefined();
    s.redo();
    expect(s.get(n.id)).toBeUndefined();
    expect(noteMarkdownOf(s.get(a.id))).toBe("# Idea\n\nDetails");
  });

  it("appends a dropped note as a new section when the element already has one, undoably", () => {
    const { s, a } = board();
    addNote(s, a.id, "# Existing\n\nBody");
    const n = makeNote({ x: 0, y: 300 }, "# Incoming\n\nMore");
    s.transact("add", (tx) => tx.add(n));
    expect(attachNote(s, n.id, a.id)).toBe("appended");
    expect(noteMarkdownOf(s.get(a.id))).toBe("# Existing\n\nBody\n\n# Incoming\n\nMore");
    expect(s.get(n.id)).toBeUndefined();
    s.undo();
    expect(noteMarkdownOf(s.get(a.id))).toBe("# Existing\n\nBody");
    expect(s.get(n.id)).toBeTruthy();
    expect(appendNoteMarkdown("", "x")).toBe("x");
  });

  it("refuses connectors and other standalone notes as targets", () => {
    const { s } = board();
    const n = makeNote({ x: 0, y: 300 }, "a");
    const m = makeNote({ x: 0, y: 400 }, "b");
    const c = makeConnector({ id: null, side: null, x: 0, y: 0 }, { id: null, side: null, x: 10, y: 0 });
    s.transact("add", (tx) => {
      tx.add(n);
      tx.add(m);
      tx.add(c);
    });
    expect(attachNote(s, n.id, c.id)).toBe("none");
    expect(attachNote(s, n.id, m.id)).toBe("none");
    expect(s.get(n.id)).toBeTruthy();
  });

  it("detaches an attached note into a standalone card, undoably", () => {
    const { s, a } = board();
    addNote(s, a.id, "# Detached\n\nText");
    const id = detachNote(s, a.id);
    expect(id).toBeTruthy();
    const card = s.get(id!) as NoteElement;
    expect(card.type).toBe("note");
    expect(card.markdown).toBe("# Detached\n\nText");
    expect(card.style).toBeTruthy();
    expect(s.get(a.id)!.note).toBeUndefined();
    // placed beside the element, not on top of it
    expect(card.x >= a.x + a.w || card.y >= a.y + a.h || card.x + card.w <= a.x).toBe(true);
    s.undo();
    expect(s.get(id!)).toBeUndefined();
    expect(noteMarkdownOf(s.get(a.id))).toBe("# Detached\n\nText");
    s.redo();
    expect((s.get(id!) as NoteElement).markdown).toBe("# Detached\n\nText");
  });

  it("deletes an attached note", () => {
    const { s, a } = board();
    addNote(s, a.id, "bye");
    expect(deleteNote(s, a.id)).toBe(true);
    expect(s.get(a.id)!.note).toBeUndefined();
    s.undo();
    expect(noteMarkdownOf(s.get(a.id))).toBe("bye");
  });
});

describe("search", () => {
  it("indexes note text without Markdown symbols", () => {
    const { s, a } = board();
    addNote(
      s,
      a.id,
      "# Andrzej **Marczewski**\n\n- [ ] Read [the book](https://example.com)\n\n> [!WARNING]\n> Watch out for *zebras*",
    );
    const card = makeNote({ x: 0, y: 400 }, "## Standalone quokka\n\n1. nested item");
    s.transact("add", (tx) => tx.add(card));
    const text = searchTextOf(s.toJSON());
    expect(text).toContain("marczewski");
    expect(text).toContain("the book");
    expect(text).toContain("zebras");
    expect(text).toContain("standalone quokka");
    expect(text).toContain("nested item");
    expect(text).not.toContain("**");
    expect(text).not.toContain("[!warning]");
    expect(text).not.toContain("https://example.com");
  });

  it("strips symbols for titles", () => {
    expect(noteTitle("# Hello **world**\n\nbody")).toBe("Hello world");
    expect(noteTitle("\n\n")).toBe("Untitled note");
    expect(noteSearchText("> [!INFO]\n> Heads up")).toBe("Heads up");
  });
});

describe("badge placement", () => {
  it("puts the note badge on the top-left, away from the link badge and the right side", () => {
    const el = makeRect({ x: 100, y: 80, w: 160, h: 80 });
    const note = noteBadge(cam, el);
    const link = linkBadge(cam, el);
    expect(note.x).toBeLessThan(el.x);
    expect(note.y).toBeLessThan(el.y);
    expect(Math.hypot(note.x - link.x, note.y - link.y)).toBeGreaterThan(40);
    // mind map fold circle is to the right of the node
    expect(note.x).toBeLessThan(el.x + el.w);
  });

  it("puts section badges at the bottom-left, clear of the title tab", () => {
    const sec = makeSection({ x: 0, y: 0, w: 400, h: 300 });
    const b = noteBadge(cam, sec);
    expect(b.y).toBeGreaterThan(sec.y + sec.h);
    expect(b.x).toBeLessThan(sec.x);
  });
});

describe("CodeRabbit review fixes (notes & search)", () => {
  it("preserves leading indentation on indented code blocks when appending notes", () => {
    const out = appendNoteMarkdown("Intro", "\n\n    first code line\n    second code line");
    expect(out).toBe("Intro\n\n    first code line\n    second code line");
  });

  it("removes connected connectors when deleting a standalone note", () => {
    const scene = new Scene();
    const n = makeNote({ x: 0, y: 0 }, "# Card");
    const s = makeRect({ x: 400, y: 0, w: 120, h: 60 });
    const c = makeConnector(
      { id: n.id, side: "right", x: 280, y: 24 },
      { id: s.id, side: "left", x: 400, y: 30 },
    );
    scene.transact("add", (tx) => {
      tx.add(n);
      tx.add(s);
      tx.add(c);
    });
    expect(deleteNote(scene, n.id)).toBe(true);
    expect(scene.get(n.id)).toBeUndefined();
    expect(scene.get(c.id)).toBeUndefined();
    scene.undo();
    expect(scene.get(n.id)).toBeDefined();
    expect(scene.get(c.id)).toBeDefined();
  });

  it("keeps element labels searchable even when an earlier element has a 20,000-char note", () => {
    const scene = new Scene();
    const first = makeRect({ x: 0, y: 0, w: 120, h: 60 }, { text: "First" });
    const second = makeRect({ x: 200, y: 0, w: 120, h: 60 }, { text: "Quokka" });
    scene.transact("add", (tx) => {
      tx.add(first);
      tx.add(second);
    });
    addNote(scene, first.id, "word ".repeat(5000));
    expect(searchTextOf(scene.data)).toContain("quokka");
  });
});
