/**
 * Phase 9 arrange actions: align, distribute, wrap in section, snap to grid, copy / paste style,
 * links and the Layout tool's tidy-up. Pure functions over the editor's scene, each one undo step.
 */
import type { Editor } from "./editor";
import type { BoardMode } from "./keyboard";
import { GRID } from "./editor";
import { makeSection } from "./elements";
import type { BoardElement, ConnectorElement, ElementId, ElementStyle, Rect } from "./types";
import { isContainer } from "./types";
import { isWireRectangle, wireContents } from "./containers";

export type AlignKind = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** Elements an arrange action can involve: not connectors (they follow their shapes), not hidden or
 * child mind map nodes (their positions come from the mind map layout). */
function arrangeable(e: BoardElement): boolean {
  return e.type !== "connector" && !(e.type === "mindnode" && (e.hidden || e.parentId));
}

/** Elements an arrange action moves: unlocked, not connectors (they follow), not hidden mind nodes. */
function movable(editor: Editor): BoardElement[] {
  return editor.scene.selected().filter((e) => !e.locked && arrangeable(e));
}

function bounds(els: Rect[]): Rect {
  const x0 = Math.min(...els.map((e) => e.x));
  const y0 = Math.min(...els.map((e) => e.y));
  const x1 = Math.max(...els.map((e) => e.x + e.w));
  const y1 = Math.max(...els.map((e) => e.y + e.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** One thing align / distribute treats as a single object: an element, or a whole group. */
export interface ArrangeUnit {
  members: BoardElement[];
  bounds: Rect;
  locked: boolean;
}

/**
 * The objects of the selection for align / distribute, as in Whimsical:
 * - connectors are left out (they are rerouted when their shapes move);
 * - a group moves as one object, even when only some of its members are selected;
 * - elements inside a selected section or frame travel with it, so they are not separate objects;
 * - locked objects stay put but still count for the selection bounds.
 * Element boxes are stored as their visual bounds (Rotate swaps width and height), so rotated
 * shapes align by what is drawn.
 */
export function arrangeUnits(editor: Editor): ArrangeUnit[] {
  const all = editor.scene.ordered();
  const selected = editor.scene.selected().filter(arrangeable);
  if (!selected.length) return [];
  const containers = selected.filter((e) => isContainer(e));
  const insideSelectedContainer = (e: BoardElement) =>
    containers.some(
      (c) => c.id !== e.id && e.x >= c.x && e.y >= c.y && e.x + e.w <= c.x + c.w && e.y + e.h <= c.y + c.h,
    );
  const units = new Map<string, BoardElement[]>();
  for (const e of selected) {
    if (insideSelectedContainer(e)) continue;
    const outer = e.groupIds[e.groupIds.length - 1];
    const key = outer ? "g:" + outer : "e:" + e.id;
    if (units.has(key)) continue;
    const members = outer ? all.filter((m) => m.groupIds.includes(outer) && arrangeable(m)) : [e];
    units.set(key, members);
  }
  return [...units.values()].map((members) => ({
    members,
    bounds: bounds(members),
    locked: members.some((m) => m.locked),
  }));
}

/** How many objects align / distribute would act on (groups count once, connectors not at all). */
export function arrangeUnitCount(editor: Editor): number {
  return arrangeUnits(editor).length;
}

/** Children that travel with a moved container (section or frame). */
function contentsOf(editor: Editor, c: BoardElement): BoardElement[] {
  if (!isContainer(c)) {
    if (editor.containersOn && isWireRectangle(c)) return wireContents(editor.scene, c);
    return [];
  }
  return editor.scene
    .ordered()
    .filter(
      (e) =>
        e.id !== c.id &&
        e.type !== "connector" &&
        e.x >= c.x &&
        e.y >= c.y &&
        e.x + e.w <= c.x + c.w &&
        e.y + e.h <= c.y + c.h,
    );
}

function moveAll(editor: Editor, label: string, moves: Map<ElementId, { dx: number; dy: number }>) {
  const real = [...moves].filter(([, m]) => Math.abs(m.dx) > 0.01 || Math.abs(m.dy) > 0.01);
  if (!real.length || editor.scene.inTransaction) return;
  editor.scene.transact(label, (tx) => {
    const done = new Set<ElementId>();
    for (const [id, m] of real) {
      const el = editor.scene.get(id);
      if (!el) continue;
      for (const e of [el, ...contentsOf(editor, el)]) {
        if (done.has(e.id)) continue;
        done.add(e.id);
        tx.update(e.id, { x: e.x + m.dx, y: e.y + m.dy });
      }
    }
    editor.liftWireContentsIn(tx);
  });
}

function unitMoves(units: ArrangeUnit[], delta: (u: ArrangeUnit) => { dx: number; dy: number }) {
  const moves = new Map<ElementId, { dx: number; dy: number }>();
  for (const u of units) {
    if (u.locked) continue;
    const d = delta(u);
    for (const m of u.members) moves.set(m.id, d);
  }
  return moves;
}

/** ⌥A ⌥H ⌥D ⌥W ⌥V ⌥S: align the selection to its own bounds. */
export function align(editor: Editor, kind: AlignKind) {
  const units = arrangeUnits(editor);
  if (units.length < 2) return;
  const b = bounds(units.map((u) => u.bounds));
  const moves = unitMoves(units, (u) => {
    const r = u.bounds;
    let dx = 0,
      dy = 0;
    if (kind === "left") dx = b.x - r.x;
    else if (kind === "center") dx = b.x + b.w / 2 - (r.x + r.w / 2);
    else if (kind === "right") dx = b.x + b.w - (r.x + r.w);
    else if (kind === "top") dy = b.y - r.y;
    else if (kind === "middle") dy = b.y + b.h / 2 - (r.y + r.h / 2);
    else dy = b.y + b.h - (r.y + r.h);
    return { dx, dy };
  });
  moveAll(editor, "Align " + kind, moves);
}

/** Distribute horizontally / vertically: the outermost objects stay, the gaps between become equal. */
export function distribute(editor: Editor, axis: "h" | "v") {
  const units = arrangeUnits(editor);
  if (units.length < 3) return;
  const pos = (u: ArrangeUnit) => (axis === "h" ? u.bounds.x : u.bounds.y);
  const size = (u: ArrangeUnit) => (axis === "h" ? u.bounds.w : u.bounds.h);
  const sorted = [...units].sort((a, b) => pos(a) - pos(b) || pos(a) + size(a) - (pos(b) + size(b)));
  const first = sorted[0]!,
    last = sorted[sorted.length - 1]!;
  const span = pos(last) + size(last) - pos(first);
  const total = sorted.reduce((a, u) => a + size(u), 0);
  const gap = (span - total) / (sorted.length - 1);
  const target = new Map<ArrangeUnit, number>();
  let at = pos(first);
  for (const u of sorted) {
    target.set(u, at - pos(u));
    at += size(u) + gap;
  }
  const moves = unitMoves(sorted, (u) => {
    const d = target.get(u)!;
    return axis === "h" ? { dx: d, dy: 0 } : { dx: 0, dy: d };
  });
  moveAll(editor, axis === "h" ? "Distribute horizontally" : "Distribute vertically", moves);
}

/** Snap to grid: top-left corners of the selection onto the 12 px grid. */
export function snapToGrid(editor: Editor) {
  const moves = new Map<ElementId, { dx: number; dy: number }>();
  for (const e of movable(editor))
    moves.set(e.id, { dx: Math.round(e.x / GRID) * GRID - e.x, dy: Math.round(e.y / GRID) * GRID - e.y });
  moveAll(editor, "Snap to grid", moves);
}

/** Wrap in section: a section around the selection, behind it, with room for its title tab. */
export function wrapInSection(editor: Editor) {
  const els = editor.scene.selected().filter((e) => e.type !== "connector");
  if (!els.length || editor.scene.inTransaction) return;
  // A mind map root stands for the whole map, so the section surrounds every visible node.
  const roots = new Set(els.filter((e) => e.type === "mindnode").map((e) => e.rootId));
  const wrapped = roots.size
    ? [
        ...els,
        ...editor.scene
          .ordered()
          .filter((e) => e.type === "mindnode" && roots.has(e.rootId) && !e.hidden && !els.includes(e)),
      ]
    : els;
  const b = bounds(wrapped);
  const pad = 36;
  const r = {
    x: Math.floor((b.x - pad) / GRID) * GRID,
    y: Math.floor((b.y - pad) / GRID) * GRID,
    w: 0,
    h: 0,
  };
  r.w = Math.ceil((b.x + b.w + pad - r.x) / GRID) * GRID;
  r.h = Math.ceil((b.y + b.h + pad - r.y) / GRID) * GRID;
  const sec = makeSection(r);
  // behind the lowest selected element, so it sits under what it wraps but over things behind them
  const order = editor.scene.data.order;
  const at = Math.min(...els.map((e) => order.indexOf(e.id)));
  editor.scene.transact("Wrap in section", (tx) => tx.add(sec, Math.max(0, at)), [sec.id]);
}

let styleClipboard: { style: ElementStyle; font?: unknown } | null = null;

/** ⌘⌥C: remember the first selected element's look. */
export function copyStyle(editor: Editor) {
  const e = editor.scene.selected()[0];
  if (!e) return;
  styleClipboard = { style: { ...e.style }, font: "font" in e ? structuredClone(e.font) : undefined };
}
export const hasCopiedStyle = () => styleClipboard !== null;

/** ⌘⌥V: apply it to the selection (colour, border, opacity, and text size / weight when both have text). */
export function pasteStyle(editor: Editor) {
  const s = styleClipboard;
  if (!s) return;
  editor.updateSelected("Paste style", (e) => {
    const style =
      e.type === "connector" || e.type === "icon"
        ? { ...e.style, stroke: s.style.stroke, strokeStyle: s.style.strokeStyle }
        : { ...s.style };
    const patch: Record<string, unknown> = { style };
    if (s.font && "font" in e && e.font) patch.font = { ...(s.font as object), align: e.font.align };
    return patch as Partial<BoardElement>;
  });
}

/** Link (K): attach a web link to the selected elements; empty removes it. */
export function setLink(editor: Editor, url: string | null) {
  const clean = url?.trim() ? normaliseUrl(url.trim()) : null;
  editor.updateSelected(clean ? "Add link" : "Remove link", () => ({ link: clean ?? undefined }));
}
export function normaliseUrl(u: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) return "mailto:" + u;
  return "https://" + u;
}

/**
 * Layout tool: tidies a flowchart left to right. Takes the selection (or, with nothing selected,
 * every shape that has a connector), puts each node in the column of its longest path from a
 * start node, keeps the current top-to-bottom order inside a column, and centres the columns.
 */
export function tidyUp(editor: Editor, gapX = 72, gapY = 48): number {
  const els = editor.scene.data.elements;
  const conns = editor.scene.ordered().filter((e): e is ConnectorElement => e.type === "connector");
  const sel = editor.scene.selected();
  const linked = new Set<ElementId>();
  for (const c of conns) {
    if (c.start.id && c.end.id) {
      linked.add(c.start.id);
      linked.add(c.end.id);
    }
  }
  const pool = (sel.length ? sel : editor.scene.ordered()).filter(
    (e) =>
      linked.has(e.id) &&
      !e.locked &&
      e.type !== "connector" &&
      e.type !== "mindnode" &&
      e.type !== "section" &&
      e.type !== "frame",
  );
  if (pool.length < 2 || editor.scene.inTransaction) return 0;
  const ids = new Set(pool.map((e) => e.id));
  const out = new Map<ElementId, ElementId[]>();
  const indeg = new Map<ElementId, number>();
  for (const id of ids) {
    out.set(id, []);
    indeg.set(id, 0);
  }
  for (const c of conns) {
    const a = c.start.id,
      b = c.end.id;
    if (!a || !b || a === b || !ids.has(a) || !ids.has(b)) continue;
    out.get(a)!.push(b);
    indeg.set(b, indeg.get(b)! + 1);
  }
  // longest-path layering (Kahn); nodes left in a cycle keep the deepest column seen so far
  const layer = new Map<ElementId, number>([...ids].map((id) => [id, 0]));
  const queue = [...ids].filter((id) => indeg.get(id) === 0);
  if (!queue.length) queue.push([...ids].sort((a, b) => els[a]!.x - els[b]!.x)[0]!);
  const seen = new Set<ElementId>();
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const n of out.get(id)!) {
      layer.set(n, Math.max(layer.get(n)!, layer.get(id)! + 1));
      indeg.set(n, indeg.get(n)! - 1);
      if (indeg.get(n)! <= 0) queue.push(n);
    }
    if (!queue.length) {
      const rest = [...ids].filter((x) => !seen.has(x));
      if (rest.length) queue.push(rest.sort((a, b) => layer.get(b)! - layer.get(a)!)[0]!);
    }
  }
  const cols: BoardElement[][] = [];
  for (const e of pool) (cols[layer.get(e.id)!] ??= []).push(e);
  const b = bounds(pool);
  const cy = b.y + b.h / 2;
  const moves = new Map<ElementId, { dx: number; dy: number }>();
  let x = b.x;
  for (const col of cols) {
    if (!col) continue;
    col.sort((p, q) => p.y + p.h / 2 - (q.y + q.h / 2));
    const w = Math.max(...col.map((e) => e.w));
    const h = col.reduce((a, e) => a + e.h, 0) + gapY * (col.length - 1);
    let y = cy - h / 2;
    for (const e of col) {
      const nx = Math.round((x + (w - e.w) / 2) / GRID) * GRID;
      const ny = Math.round(y / GRID) * GRID;
      moves.set(e.id, { dx: nx - e.x, dy: ny - e.y });
      y += e.h + gapY;
    }
    x += w + gapX;
  }
  moveAll(editor, "Tidy up", moves);
  return pool.length;
}

/** Requests for board UI the editor cannot show itself (menus, sheets, popovers). */
export type UiRequest =
  | "commands"
  | "shortcuts"
  | "link"
  | "search"
  /** ⌘⇧C: copy the selection as a PNG image (needs the DOM, so the board view does it) */
  | "copy-png"
  /** ⌘⇧D done: confirm it with a short notice */
  | "saved-default";

/** Keyboard shortcuts for the Phase 9 actions. Whimsical documents none of these, so they follow
 * common design-tool conventions and are marked "ours" in the shortcut sheet. The align shortcuts
 * ⌥A ⌥H ⌥D ⌥W ⌥V ⌥S are Whimsical's. ⇧⌥H / ⇧⌥V are Whimsical's Lay out shortcuts, so distribute has none. */
export function registerArrangeBindings(editor: Editor, ui: (r: UiRequest) => void) {
  const many = () => arrangeUnitCount(editor) > 1;
  const has = () => editor.scene.selection.size > 0;
  const modes: BoardMode[] = ["diagram", "wireframe"];
  const al = (key: string, kind: AlignKind, label: string) => ({
    id: "align-" + kind,
    key,
    alt: true,
    when: many,
    run: () => align(editor, kind),
    label,
    ours: true,
  });
  editor.keymap.register(
    al("a", "left", "Align left"),
    al("h", "center", "Center horizontally"),
    al("d", "right", "Align right"),
    al("w", "top", "Align top"),
    al("v", "middle", "Center vertically"),
    al("s", "bottom", "Align bottom"),
    {
      id: "copy-style",
      key: "c",
      mod: true,
      alt: true,
      when: has,
      run: () => copyStyle(editor),
      label: "Copy style",
      ours: true,
    },
    {
      id: "paste-style",
      key: "v",
      mod: true,
      alt: true,
      when: has,
      run: () => pasteStyle(editor),
      label: "Paste style",
      ours: true,
    },
    { id: "link", key: "k", modes, when: has, run: () => ui("link"), label: "Add link" },
    {
      id: "open-note",
      key: "m",
      mod: true,
      shift: true,
      modes,
      when: () =>
        editor.scene.selection.size === 1 && !editor.scene.selected().every((e) => e.type === "connector"),
      run: () => editor.openOrCreateNote(),
      label: "Add / open note",
      ours: true,
    },
    { id: "commands", key: "k", mod: true, run: () => ui("commands"), label: "Command menu" },
    { id: "search", key: "j", mod: true, run: () => ui("search"), label: "Search boards" },
    { id: "shortcuts", key: "?", run: () => ui("shortcuts"), label: "Keyboard shortcuts" },
  );
}
