import type { BoardElement, SceneData } from "../canvas/types";
import { noteMarkdownOf, noteSearchText } from "../canvas/notes";

/**
 * Board file format, version 1 (`.wcboard`, UTF-8 JSON, pretty-printed so humans and AI agents can read it):
 *
 * {
 *   "format": "whimsical-clone/board",
 *   "version": 1,
 *   "id": "b…",                 // stable id, also kept in the app index (recognises moved files)
 *   "name": "Product ideas",
 *   "createdAt": "2026-12-15T14:00:00.000Z",
 *   "modifiedAt": "2026-12-15T14:05:00.000Z",
 *   "elements": [               // back-to-front paint order
 *     { "id": "e…", "type": "rect", "x": 0, "y": 0, "w": 160, "h": 96, "rotation": 0,
 *       "groupIds": [], "locked": false, "radius": 4, "text": "",
 *       "style": { "fill": "#ffffff", "stroke": "#293845", "strokeStyle": "solid", "strokeWidth": 1.5, "opacity": 1 } }
 *   ]
 * }
 *
 * Coordinates are canvas units (1 unit = 1 CSS px at 100 % zoom). Unknown fields are preserved by readers
 * that round-trip elements; newer versions must bump `version` and add a migration in `parseBoard`.
 *
 * The version stays 1 on purpose. Builds already released reject any version above 1 as damaged and
 * may then save the older local backup over the file. New fields (mobile and vertical tabs, button
 * `variant`) are plain JSON properties those builds keep when they save, and a button that only
 * stored its style in `checked` is migrated to `variant` when opened here.
 * Version 2 files written by development builds still open.
 */
export const BOARD_FORMAT = "whimsical-clone/board";
export const BOARD_VERSION = 1;
/** Highest file version this build can read (development builds wrote version 2). */
export const BOARD_READ_VERSION = 2;
export const BOARD_EXT = "wcboard";

export interface BoardFile {
  format: typeof BOARD_FORMAT;
  version: number;
  id: string;
  name: string;
  createdAt: string;
  modifiedAt: string;
  elements: BoardElement[];
}

export class BoardFormatError extends Error {
  override name = "BoardFormatError";
}

/** The file was written by a newer app. It is not damaged and must never be replaced by a backup. */
export class BoardNewerVersionError extends Error {
  override name = "BoardNewerVersionError";
}

export function serializeBoard(
  meta: { id: string; name: string; createdAt: number; modifiedAt: number },
  scene: SceneData,
): string {
  const file: BoardFile = {
    format: BOARD_FORMAT,
    version: BOARD_VERSION,
    id: meta.id,
    name: meta.name,
    createdAt: new Date(meta.createdAt).toISOString(),
    modifiedAt: new Date(meta.modifiedAt).toISOString(),
    elements: scene.order.map((id) => scene.elements[id]!).filter(Boolean),
  };
  return JSON.stringify(file, null, 1) + "\n";
}

const BUTTON_VARIANTS = new Set(["solid", "outline", "text"]);

/**
 * Version 1 stored a button's filled/outline style in `checked`. Version 2 stores it only in `variant`.
 * An explicit valid variant wins; otherwise `checked: false` becomes outline and anything else solid.
 */
function migrateV1Element(el: BoardElement): BoardElement {
  if (el.type !== "wire" || el.kind !== "button") return el;
  const variant = el.variant;
  if (typeof variant === "string" && BUTTON_VARIANTS.has(variant)) return el;
  return { ...el, variant: el.checked === false ? "outline" : "solid" };
}

export function parseBoard(text: string): BoardFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BoardFormatError("Not a valid board file (damaged or incomplete JSON)");
  }
  if (!raw || typeof raw !== "object") throw new BoardFormatError("Not a board file");
  const f = raw as Partial<BoardFile>;
  if (f.format !== BOARD_FORMAT) throw new BoardFormatError("Not a Whimsy board file");
  if (typeof f.version !== "number")
    throw new BoardFormatError(`Board file version ${String(f.version)} needs a newer version of the app`);
  if (f.version > BOARD_READ_VERSION)
    throw new BoardNewerVersionError(
      `Board file version ${String(f.version)} needs a newer version of the app`,
    );
  if (typeof f.id !== "string" || !Array.isArray(f.elements))
    throw new BoardFormatError("Board file is missing its id or elements");
  const elements = f.elements
    .filter(
      (e): e is BoardElement =>
        !!e &&
        typeof e === "object" &&
        typeof e.id === "string" &&
        typeof e.type === "string" &&
        [e.x, e.y, e.w, e.h].every(Number.isFinite),
    )
    .map((e) => migrateV1Element(e));
  return {
    format: BOARD_FORMAT,
    version: BOARD_VERSION,
    id: f.id,
    name: typeof f.name === "string" && f.name.trim() ? f.name : "Untitled board",
    createdAt: typeof f.createdAt === "string" ? f.createdAt : new Date().toISOString(),
    modifiedAt: typeof f.modifiedAt === "string" ? f.modifiedAt : new Date().toISOString(),
    elements,
  };
}

export function sceneFromFile(f: BoardFile): SceneData {
  const elements: SceneData["elements"] = {};
  for (const e of f.elements) elements[e.id] = e;
  return { elements, order: f.elements.map((e) => e.id) };
}

/** Text searched by global search (names + any text inside elements + note text, without Markdown symbols). */
export function searchTextOf(scene: SceneData): string {
  const labels: string[] = [];
  const notes: string[] = [];
  for (const id of scene.order) {
    const e = scene.elements[id] as unknown as { text?: unknown };
    if (typeof e?.text === "string" && e.text.trim()) labels.push(e.text.trim());
    const md = noteMarkdownOf(scene.elements[id]);
    if (md) {
      const plain = noteSearchText(md);
      if (plain) notes.push(plain);
    }
  }
  return [...labels, ...notes].join(" ").toLowerCase().slice(0, 20000);
}

/** FNV-1a 32-bit hash of the content, used to detect "content changed" for thumbnails. */
/**
 * Bump when the renderer starts drawing content that an older build omitted (for example the
 * mobile and vertical tabs). Stored thumbnail hashes from the older renderer then no longer match,
 * so the preview is regenerated even if the board content itself did not change.
 */
export const THUMBNAIL_RENDER_REV = 2;

/** Hash stored with a library thumbnail: content plus the renderer revision that drew it. */
export function thumbnailHash(scene: SceneData): string {
  return `${THUMBNAIL_RENDER_REV}:${contentHash(scene)}`;
}

export function contentHash(scene: SceneData): string {
  const s = JSON.stringify(scene.order.map((id) => scene.elements[id]));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0") + s.length.toString(16);
}
