/**
 * Markdown notes (#49): one note per element (never on connectors), plus standalone note cards.
 *
 * - Attached note: `note: { markdown, pinned? }` on the element.
 * - Standalone note: an element `type: "note"` with `markdown`.
 *
 * Every change goes through a scene transaction, so it is one undo step and autosaves like
 * everything else. The panel editor that writes these notes comes in the next PR.
 */
import { newId } from "./ids";
import { defaultStyle } from "./style";
import type { Scene } from "./scene";
import type { BoardElement, ElementId, NoteElement, Point, Rect } from "./types";

/** Default size of a new standalone note card (title-only cards are short). */
export const NOTE_CARD_SIZE = { w: 280, h: 48 };

/** Elements that can hold an attached note: everything except connectors. */
export function canHoldNote(el: BoardElement | undefined | null): boolean {
  return !!el && el.type !== "connector" && el.type !== "note";
}

export function isNoteElement(el: BoardElement | undefined | null): el is NoteElement {
  return !!el && el.type === "note";
}

/** Markdown of the note an element carries: its own for a standalone note, else its attached note. */
export function noteMarkdownOf(el: BoardElement | undefined | null): string | null {
  if (!el) return null;
  if (el.type === "note") return typeof el.markdown === "string" ? el.markdown : "";
  if (el.type === "connector") return null;
  const n = el.note;
  return n && typeof n.markdown === "string" ? n.markdown : null;
}

export function hasNote(el: BoardElement | undefined | null): boolean {
  return noteMarkdownOf(el) !== null;
}

/** Inline Markdown removed, for titles and search. */
export function plainMarkdown(md: string): string {
  return md
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, "$1$2")
    .replace(/(^|[^\w])_([^_\n]+?)_(?!\w)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1");
}

/** Note text without Markdown symbols, for search (⌘J). */
export function noteSearchText(md: string): string {
  const lines: string[] = [];
  for (const raw of md.replace(/\r\n?/g, "\n").split("\n")) {
    let l = raw.trim();
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(l)) continue;
    l = l.replace(/^(>\s?)+/, "");
    if (/^\[!(WARNING|NOTE|INFO|IMPORTANT|QUESTION|TIP|CAUTION|ALARM)\]$/i.test(l)) continue;
    l = l.replace(/^\[!(WARNING|NOTE|INFO|IMPORTANT|QUESTION|TIP|CAUTION|ALARM)\]\s*/i, "");
    l = l.replace(/^#{1,6}\s+/, "");
    l = l.replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "");
    l = plainMarkdown(l).trim();
    if (l) lines.push(l);
  }
  return lines.join(" ");
}

/** Title shown on a standalone card: the first non-empty line, without Markdown symbols. */
export function noteTitle(md: string): string {
  for (const raw of md.replace(/\r\n?/g, "\n").split("\n")) {
    const t = noteSearchText(raw).trim();
    if (t) return t;
  }
  return "Untitled note";
}

export function makeNote(
  r: Partial<Rect> & Point,
  markdown = "",
  extra: Partial<NoteElement> = {},
): NoteElement {
  return {
    id: newId("e"),
    type: "note",
    x: r.x,
    y: r.y,
    w: r.w ?? NOTE_CARD_SIZE.w,
    h: r.h ?? NOTE_CARD_SIZE.h,
    rotation: 0,
    groupIds: [],
    locked: false,
    style: { ...defaultStyle(), fill: "#ffffff", stroke: "#d5dde5", strokeWidth: 1 },
    markdown,
    preview: "title",
    ...extra,
  };
}

/**
 * Appends `incoming` to `existing` as a new section, separated by a blank line. The incoming
 * Markdown is kept as written, so a leading `# Title` still reads as the new section's heading.
 */
export function appendNoteMarkdown(existing: string, incoming: string): string {
  const a = existing.replace(/\s+$/, "");
  const b = incoming.replace(/^(?:[ \t]*\r?\n)+/, "").replace(/\s+$/, "");
  if (!a) return b;
  if (!b) return a;
  return a + "\n\n" + b;
}

/**
 * Sets the Markdown of an element's note (attached or standalone). An empty Markdown on an
 * element removes its attached note. Connectors are ignored.
 */
export function setNoteMarkdown(scene: Scene, id: ElementId, markdown: string, label = "Edit note"): boolean {
  const el = scene.get(id);
  if (!el || el.type === "connector") return false;
  if (el.type === "note") {
    if (el.markdown === markdown) return false;
    scene.transact(label, (tx) => tx.update(id, { markdown }));
    return true;
  }
  if (!markdown.trim()) return deleteNote(scene, id);
  if (el.note?.markdown === markdown) return false;
  scene.transact(label, (tx) => tx.update(id, { note: { ...(el.note ?? {}), markdown } }));
  return true;
}

/** Adds an empty (or given) note to an element that has none. */
export function addNote(scene: Scene, id: ElementId, markdown = ""): boolean {
  const el = scene.get(id);
  if (!canHoldNote(el) || el!.note) return false;
  scene.transact("Add note", (tx) => tx.update(id, { note: { markdown, pinned: false } }));
  return true;
}

/** Removes an element's attached note, or deletes a standalone note. */
export function deleteNote(scene: Scene, id: ElementId): boolean {
  const el = scene.get(id);
  if (!el) return false;
  if (el.type === "note") {
    scene.transact("Delete note", (tx) => {
      for (const cid of scene.connectorsOf(id)) tx.remove(cid);
      tx.remove(id);
    });
    return true;
  }
  if (!el.note || el.type === "connector") return false;
  scene.transact("Delete note", (tx) => tx.update(id, { note: undefined }));
  return true;
}

export type AttachResult = "attached" | "appended" | "none";

/**
 * Attaches a standalone note to an element. If the element already has a note, the standalone
 * note is appended to it as a new section (Anthony, 30 Dec 2026). One undo step either way.
 */
export function attachNote(scene: Scene, noteId: ElementId, targetId: ElementId): AttachResult {
  const n = scene.get(noteId);
  const t = scene.get(targetId);
  if (!isNoteElement(n) || !canHoldNote(t) || noteId === targetId) return "none";
  const incoming = n!.markdown ?? "";
  const existing = t!.note && typeof t!.note.markdown === "string" ? t!.note.markdown : null;
  const appended = existing !== null;
  scene.transact(
    appended ? "Append note" : "Attach note",
    (tx) => {
      tx.update(targetId, {
        note: appended
          ? { ...t!.note!, markdown: appendNoteMarkdown(existing!, incoming) }
          : { markdown: incoming, pinned: false },
      });
      tx.remove(noteId);
    },
    [targetId],
  );
  return appended ? "appended" : "attached";
}

/** Where a detached note goes: to the right of its element, or below if that is taken. */
function detachedSpot(scene: Scene, el: BoardElement): Point {
  const gap = 32;
  const size = NOTE_CARD_SIZE;
  const candidates = [
    { x: el.x + el.w + gap, y: el.y },
    { x: el.x, y: el.y + el.h + gap },
    { x: el.x - size.w - gap, y: el.y },
    { x: el.x, y: el.y - size.h - gap },
  ];
  const others = scene.ordered().filter((o) => o.id !== el.id && o.type !== "connector");
  for (const c of candidates) {
    const box = { ...c, ...size };
    const hit = others.some(
      (o) => box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y,
    );
    if (!hit) return c;
  }
  return candidates[1]!;
}

/** Turns an element's attached note into a standalone note card. Returns the new note's id. */
export function detachNote(scene: Scene, id: ElementId, at?: Point): ElementId | null {
  const el = scene.get(id);
  if (!el || el.type === "note" || el.type === "connector" || !el.note) return null;
  const spot = at ?? detachedSpot(scene, el);
  const note = makeNote(spot, el.note.markdown);
  scene.transact(
    "Detach note",
    (tx) => {
      tx.update(id, { note: undefined });
      tx.add(note);
    },
    [note.id],
  );
  return note.id;
}

/**
 * Fills in what a note needs to be drawn and kept: base fields older files or hand edits may
 * lack, and a string `markdown`. Also drops a `note` stored on a connector.
 */
export function normalizeNoteFields(el: BoardElement): BoardElement {
  let e = el;
  if (e.type === "connector" && e.note !== undefined) {
    const { note: _drop, ...rest } = e;
    e = rest as BoardElement;
  } else if (e.note !== undefined && e.type !== "note") {
    const n = e.note as unknown;
    if (typeof n === "string") e = { ...e, note: { markdown: n } };
    else if (!n || typeof n !== "object" || typeof (n as { markdown?: unknown }).markdown !== "string") {
      const { note: _drop, ...rest } = e;
      e = rest as BoardElement;
    }
  }
  if (e.type === "note") {
    const n = e as NoteElement;
    const fix: Partial<NoteElement> = {};
    if (typeof n.markdown !== "string") fix.markdown = "";
    if (!n.style || typeof n.style !== "object")
      fix.style = { ...defaultStyle(), fill: "#ffffff", stroke: "#d5dde5", strokeWidth: 1 };
    if (!Array.isArray(n.groupIds)) fix.groupIds = [];
    if (typeof n.locked !== "boolean") fix.locked = false;
    if (typeof n.rotation !== "number") fix.rotation = 0;
    e = Object.keys(fix).length ? { ...n, ...fix } : n;
  }
  return e;
}
