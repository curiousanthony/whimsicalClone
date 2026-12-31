/**
 * Right-click menu actions that match Whimsical's (reference 10b-right-click-context-menu and
 * whimsical.com/learn): Delete keeping connections, Save as default style, Set as board thumbnail,
 * Copy as Text / Mermaid, Paste as sticky notes / mind map, Reverse connector.
 * Pure TypeScript over the editor and scene: no DOM, unit-tested in tests/menu.test.ts.
 */
import type { Editor } from "./editor";
import { makeConnector, makeSticky, STICKY_SIZE } from "./elements";
import { BRANCH_COLOURS, childrenOf, makeMindNode } from "./mindmap";
import { GRID } from "./editor";
import {
  hasText,
  type BoardElement,
  type ConnectorElement,
  type ElementId,
  type ElementStyle,
  type MindNodeElement,
  type Point,
  type TextStyle,
} from "./types";

// ---------------------------------------------------------------- delete keeping connections

/**
 * ⌘⌫ Delete keeping connections: removes the selected shapes and joins what pointed into each of
 * them to what it pointed to (A → B → C becomes A → C), keeping the incoming arrow's look and label.
 * Returns how many bridging connectors were made.
 */
export function deleteKeepingConnections(editor: Editor): number {
  const scene = editor.scene;
  if (scene.inTransaction || scene.selection.size === 0) return 0;
  const gone = new Set(
    scene
      .selected()
      .filter((e) => !e.locked && e.type !== "connector")
      .map((e) => e.id),
  );
  if (!gone.size) return 0;
  const conns = scene.ordered().filter((e): e is ConnectorElement => e.type === "connector");
  // follow chains through several deleted shapes (A → x → y → B gives A → B)
  const outOf = (id: ElementId) => conns.filter((c) => c.start.id === id && c.end.id && c.end.id !== id);
  const bridges: ConnectorElement[] = [];
  const seen = new Set<string>();
  for (const c of conns) {
    const from = c.start.id;
    const mid = c.end.id;
    if (!from || !mid || gone.has(from) || !gone.has(mid)) continue;
    const targets = new Set<ElementId>();
    const stack = [mid];
    const visited = new Set<ElementId>();
    while (stack.length) {
      const id = stack.pop()!;
      if (visited.has(id)) continue;
      visited.add(id);
      for (const o of outOf(id)) {
        if (gone.has(o.end.id!)) stack.push(o.end.id!);
        else targets.add(o.end.id!);
      }
    }
    for (const t of targets) {
      const key = from + ">" + t;
      if (t === from || seen.has(key)) continue;
      seen.add(key);
      const a = scene.get(from)!;
      const b = scene.get(t)!;
      bridges.push(
        makeConnector(
          { id: from, side: null, x: a.x + a.w / 2, y: a.y + a.h / 2 },
          { id: t, side: null, x: b.x + b.w / 2, y: b.y + b.h / 2 },
          {
            style: { ...c.style },
            routing: c.routing,
            arrowStart: c.arrowStart,
            arrowEnd: c.arrowEnd,
            text: c.text,
          },
        ),
      );
    }
  }
  const remove = new Set(gone);
  for (const id of gone) for (const cid of scene.connectorsOf(id)) remove.add(cid);
  scene.transact(
    "Delete keeping connections",
    (tx) => {
      remove.forEach((id) => tx.remove(id));
      bridges.forEach((b) => tx.add(b));
    },
    [],
  );
  return bridges.length;
}

// ---------------------------------------------------------------- default styles

/** What "Save as default style" remembers for one kind of element. */
export interface SavedStyle {
  style: ElementStyle;
  font?: Partial<TextStyle>;
  radius?: number;
}
const STORE_KEY = "wc.defaultStyles.v1";
let defaults: Record<string, SavedStyle> | null = null;

function store(): Record<string, SavedStyle> {
  if (defaults) return defaults;
  defaults = {};
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY);
    if (raw) defaults = JSON.parse(raw) as Record<string, SavedStyle>;
  } catch {
    /* no storage (tests, private mode): defaults last for the session */
  }
  return defaults!;
}
function persist() {
  try {
    globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(defaults ?? {}));
  } catch {
    /* best effort */
  }
}
/** Forgets every saved default (tests, and a future settings screen). */
export function resetDefaultStyles() {
  defaults = {};
  persist();
}

/** Key a default style is saved under: each shape kind, stickies, text, connectors and wireframe kinds. */
export function styleKey(el: BoardElement): string | null {
  switch (el.type) {
    case "shape":
      return "shape:" + el.shape;
    case "sticky":
    case "text":
    case "connector":
    case "section":
      return el.type;
    case "wire":
      return "wire:" + el.kind;
    default:
      return null; // mind maps colour themselves, icons and strokes have their own pickers
  }
}

/** ⌘⇧D: new elements of the same kind as each selected element get its look from now on. */
export function saveAsDefaultStyle(editor: Editor): number {
  const s = store();
  let n = 0;
  for (const el of editor.scene.selected()) {
    const k = styleKey(el);
    if (!k) continue;
    const saved: SavedStyle = { style: { ...el.style } };
    if ("font" in el) saved.font = { ...el.font };
    if (el.type === "shape") saved.radius = el.radius;
    s[k] = saved;
    n++;
  }
  if (n) persist();
  return n;
}
export const hasDefaultStyle = (el: BoardElement) => {
  const k = styleKey(el);
  return !!k && !!store()[k];
};

/** Applies a saved default to a freshly made element (wireframe kinds only in wireframe mode). */
export function withDefaultStyle<T extends BoardElement>(el: T): T {
  const k = styleKey(el);
  const d = k ? store()[k] : undefined;
  if (!d) return el;
  const out = { ...el, style: { ...el.style, ...d.style } } as T;
  if (d.font && "font" in out) (out as { font: TextStyle }).font = { ...out.font, ...d.font } as TextStyle;
  if (d.radius !== undefined && out.type === "shape") out.radius = d.radius;
  return out;
}

// ---------------------------------------------------------------- board thumbnail

/** Set as board thumbnail: the home screen card shows just these elements. */
export function setBoardThumbnail(editor: Editor) {
  const ids = new Set(editor.scene.selection);
  if (!ids.size || editor.scene.inTransaction) return;
  const els = editor.scene.ordered();
  editor.scene.transact(
    "Set as board thumbnail",
    (tx) => {
      for (const e of els) {
        if (ids.has(e.id) && !e.thumb) tx.update(e.id, { thumb: true });
        else if (!ids.has(e.id) && e.thumb) tx.update(e.id, { thumb: undefined });
      }
    },
    [...ids],
  );
}
export function removeBoardThumbnail(editor: Editor) {
  const marked = editor.scene.ordered().filter((e) => e.thumb);
  if (!marked.length || editor.scene.inTransaction) return;
  editor.scene.transact(
    "Remove board thumbnail",
    (tx) => marked.forEach((e) => tx.update(e.id, { thumb: undefined })),
    [...editor.scene.selection],
  );
}
export const hasBoardThumbnail = (editor: Editor) => editor.scene.ordered().some((e) => e.thumb);
/** The selection is exactly the current custom thumbnail. */
export function selectionIsThumbnail(editor: Editor): boolean {
  const marked = editor.scene.ordered().filter((e) => e.thumb);
  return (
    marked.length > 0 &&
    marked.length === editor.scene.selection.size &&
    marked.every((e) => editor.scene.selection.has(e.id))
  );
}

// ---------------------------------------------------------------- copy as text / Mermaid

const readingOrder = (a: BoardElement, b: BoardElement) => (Math.abs(a.y - b.y) < 12 ? a.x - b.x : a.y - b.y);

/**
 * Copy as ▸ Text: mind maps become an indented outline ("- " per level, two spaces deep), other
 * elements their text in reading order, one per line.
 */
export function textOf(editor: Editor, els: BoardElement[]): string {
  const d = editor.scene.data;
  const ids = new Set(els.map((e) => e.id));
  const lines: string[] = [];
  const done = new Set<ElementId>();
  const walk = (n: MindNodeElement, depth: number) => {
    done.add(n.id);
    lines.push("  ".repeat(depth) + "- " + n.text.replace(/\n/g, " ").trim());
    for (const k of childrenOf(d.elements, d.order, n.id)) if (ids.has(k.id)) walk(k, depth + 1);
  };
  const sorted = [...els].sort(readingOrder);
  for (const el of sorted) {
    if (done.has(el.id)) continue;
    if (el.type === "mindnode") {
      // start at the highest selected ancestor
      let top: MindNodeElement = el;
      for (
        let p = top.parentId ? d.elements[top.parentId] : undefined;
        p && p.type === "mindnode" && ids.has(p.id);
        p = p.parentId ? d.elements[p.parentId] : undefined
      )
        top = p;
      if (!done.has(top.id)) walk(top, 0);
      continue;
    }
    if (el.type !== "connector" && hasText(el) && el.text.trim()) lines.push(el.text.trim());
  }
  return lines.join("\n");
}

const MERMAID_SHAPES: Record<string, [string, string]> = {
  rect: ["[", "]"],
  pill: ["([", "])"],
  oval: ["((", "))"],
  diamond: ["{", "}"],
  hexagon: ["{{", "}}"],
  cylinder: ["[(", ")]"],
  trapezoid: ["[/", "\\]"],
};

/**
 * Copy as ▸ Mermaid (Whimsical offers it for flowcharts): every shape, sticky and text block becomes
 * a node, every connector between two of them an edge, with its label. Left to right.
 */
export function mermaidOf(editor: Editor, els: BoardElement[]): string {
  const nodes = els
    .filter((e) => e.type === "shape" || e.type === "sticky" || e.type === "text" || e.type === "wire")
    .sort(readingOrder);
  const name = new Map<ElementId, string>(nodes.map((n, i) => [n.id, "n" + (i + 1)]));
  const q = (s: string) => '"' + s.replace(/"/g, "#quot;").replace(/\n/g, "<br>") + '"';
  const out = ["flowchart LR"];
  for (const n of nodes) {
    const [a, b] = n.type === "shape" ? (MERMAID_SHAPES[n.shape] ?? ["[", "]"]) : ["[", "]"];
    const label = hasText(n) && n.text.trim() ? n.text.trim() : n.type === "shape" ? n.shape : n.type;
    out.push("  " + name.get(n.id)! + a + q(label) + b);
  }
  const conns = (els.some((e) => e.type === "connector") ? els : editor.scene.ordered()).filter(
    (e): e is ConnectorElement => e.type === "connector",
  );
  for (const c of conns) {
    const a = c.start.id ? name.get(c.start.id) : undefined;
    const b = c.end.id ? name.get(c.end.id) : undefined;
    if (!a || !b) continue;
    const both = c.arrowStart !== "none" && c.arrowEnd !== "none";
    const fwd = c.arrowEnd !== "none";
    const back = !fwd && c.arrowStart !== "none";
    const [from, to] = back ? [b, a] : [a, b];
    const arrow = both ? "<-->" : fwd || back ? "-->" : "---";
    const label = c.text.trim() ? "|" + q(c.text.trim()) + "|" : "";
    out.push("  " + from + " " + arrow + label + " " + to);
  }
  return out.join("\n");
}

// ---------------------------------------------------------------- paste as

/** Lines of pasted text with their indent depth (tabs, 2 or 4 spaces, bullets and numbers stripped). */
export function outline(text: string): { depth: number; text: string }[] {
  const rows = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((l) => l.trim());
  const indents = rows.map((l) => (/^[\t ]*/.exec(l)![0] ?? "").replace(/\t/g, "    ").length);
  const steps = [...new Set(indents)].sort((a, b) => a - b);
  return rows.map((l, i) => ({
    depth: steps.indexOf(indents[i]!),
    text: l
      .trim()
      .replace(/^([-*+•]|\d+[.)])\s+/, "")
      .replace(/^#+\s+/, ""),
  }));
}

/** Paste as ▸ Sticky notes: one note per line, in rows of four from \`at\`. */
export function pasteAsStickies(editor: Editor, text: string, at: Point): number {
  const rows = outline(text).filter((r) => r.text);
  if (!rows.length || editor.scene.inTransaction) return 0;
  const gap = GRID * 2;
  const notes = rows.map((r, i) =>
    makeSticky(
      {
        x: Math.round((at.x + (i % 4) * (STICKY_SIZE.w + gap)) / GRID) * GRID,
        y: Math.round((at.y + Math.floor(i / 4) * (STICKY_SIZE.h + gap)) / GRID) * GRID,
        w: STICKY_SIZE.w,
        h: STICKY_SIZE.h,
      },
      { text: r.text },
    ),
  );
  editor.scene.transact(
    "Paste as sticky notes",
    (tx) => notes.forEach((n) => tx.add(n)),
    notes.map((n) => n.id),
  );
  return notes.length;
}

/**
 * Paste as ▸ Mind map: the first line (or a single top-level line) is the root, indented lines its
 * branches. Several top-level lines hang under the first one.
 */
export function pasteAsMindMap(editor: Editor, text: string, at: Point): number {
  const rows = outline(text).filter((r) => r.text);
  if (!rows.length || editor.scene.inTransaction) return 0;
  const root = makeMindNode({ x: Math.round(at.x / GRID) * GRID, y: Math.round(at.y / GRID) * GRID });
  root.text = rows[0]!.text;
  const nodes: MindNodeElement[] = [root];
  // stack of [depth, node]; extra top-level lines become children of the root
  const stack: { depth: number; node: MindNodeElement }[] = [{ depth: -1, node: root }];
  const base = rows[0]!.depth;
  const count = new Map<ElementId, number>();
  for (const r of rows.slice(1)) {
    const depth = Math.max(0, r.depth - base);
    while (stack.length > 1 && stack[stack.length - 1]!.depth >= depth) stack.pop();
    const parent = stack[stack.length - 1]!.node;
    const index = count.get(parent.id) ?? 0;
    count.set(parent.id, index + 1);
    const colour = !parent.parentId ? BRANCH_COLOURS[index % BRANCH_COLOURS.length]! : parent.colour;
    const n = makeMindNode({ x: root.x, y: root.y }, { rootId: root.id, parentId: parent.id, index, colour });
    n.text = r.text;
    nodes.push(n);
    stack.push({ depth, node: n });
  }
  editor.scene.transact(
    "Paste as mind map",
    (tx) => {
      nodes.forEach((n) => tx.add(n));
      editor.relayoutMind(tx, root.id);
    },
    [root.id],
  );
  return nodes.length;
}

// ---------------------------------------------------------------- connectors

/** Reverse direction: swaps a connector's ends (and its arrowheads stay where they point). */
export function reverseConnectors(editor: Editor) {
  editor.updateSelected("Swap endpoints", (e) =>
    e.type === "connector"
      ? ({
          arrowStart: e.arrowEnd,
          arrowEnd: e.arrowStart,
          arrowStartLast:
            e.arrowEndLast ?? (e.arrowEnd !== "none" && e.arrowEnd !== "triangle" ? e.arrowEnd : undefined),
          arrowEndLast:
            e.arrowStartLast ??
            (e.arrowStart !== "none" && e.arrowStart !== "triangle" ? e.arrowStart : undefined),
        } as Partial<BoardElement>)
      : {},
  );
}
