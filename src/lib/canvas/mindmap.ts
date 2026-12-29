import { newId } from "./ids";
import { defaultStyle } from "./style";
import { LINE_HEIGHT, textHeight, textWidth } from "./text";
import type { BoardElement, ElementId, MindNodeElement, Point, TextStyle } from "./types";

/** Horizontal gap between a node and its children, and vertical gap between siblings. */
// Measured against Whimsical (06b reference): the label-to-label gap is about 2.4× the sibling pitch.
export const MIND_GAP_X = 88;
export const MIND_GAP_Y = 22;
export const MIND_MAX_W = 340;
/** Root sits on a white card; other nodes are bare text (Whimsical reference 06b-mind-map-anthony). */
export const MIND_PAD = { root: { x: 18, y: 14 }, node: { x: 6, y: 4 } };
/** Short straight stub after a parent's label before its branches curve away. */
export const MIND_STUB = 10;

/** The fold circle after a node's label: count when collapsed (r 8), ring on hover when open (r 5.5). */
export function mindToggle(el: MindNodeElement): { x: number; y: number; r: number } {
  const r = el.collapsed ? 8 : 5.5;
  return { x: el.x + el.w + MIND_STUB + r, y: el.y + el.h / 2, r };
}

/** Forgiving click target around a fold circle; the label itself stays available for editing. */
export function inMindToggle(el: MindNodeElement, p: Point, zoom: number): boolean {
  const t = mindToggle(el);
  const d = Math.hypot(p.x - t.x, p.y - t.y);
  if (d <= t.r) return true;
  if (p.x <= el.x + el.w && Math.abs(p.y - t.y) <= el.h / 2) return false;
  // At least 11 screen pixels around the centre, but never reaching the next column when zoomed out.
  const radius = Math.max(t.r + 3 / zoom, Math.min(Math.max(t.r + 6 / zoom, 11 / zoom), 40));
  return d <= radius;
}

/** Continuous hover area from the label, across the gap, to the fold circle and a little beyond it. */
export function inMindTogglePath(el: MindNodeElement, p: Point, zoom: number): boolean {
  if (inMindToggle(el, p, zoom)) return true;
  const t = mindToggle(el);
  const pad = 4 / zoom;
  const end = t.x + t.r + Math.max(6 / zoom, Math.min(8 / zoom, 30));
  const vertical = Math.max(el.h / 2 + pad, Math.min(14 / zoom, el.h / 2 + MIND_GAP_Y / 2));
  return p.x >= el.x + el.w - pad && p.x <= end && Math.abs(p.y - t.y) <= vertical;
}

/** One colour per main branch (cycled). */
export const BRANCH_COLOURS = [
  "#7b4fe0",
  "#2f80ed",
  "#14a38b",
  "#f2711c",
  "#d6409f",
  "#3aa14b",
  "#e0a800",
  "#e5484d",
];

export function mindFont(level: number): TextStyle {
  if (level === 0) return { size: 20, bold: false, align: "center" };
  if (level === 1) return { size: 16, bold: false, align: "left" };
  return { size: 14, bold: false, align: "left" };
}

export function makeMindNode(
  at: Point,
  extra: Partial<MindNodeElement> & { rootId?: ElementId } = {},
): MindNodeElement {
  const id = extra.id ?? newId("e");
  return {
    id,
    type: "mindnode",
    x: at.x,
    y: at.y,
    w: 120,
    h: 44,
    rotation: 0,
    groupIds: [],
    locked: false,
    style: { ...defaultStyle(), strokeWidth: 1.5 },
    rootId: extra.rootId ?? id,
    parentId: null,
    index: 0,
    collapsed: false,
    hidden: false,
    text: "",
    font: mindFont(0),
    colour: BRANCH_COLOURS[0]!,
    anchor: null,
    icon: null,
    ...extra,
  };
}

type Els = Record<ElementId, BoardElement>;

export function isMind(el: BoardElement | undefined | null): el is MindNodeElement {
  return el?.type === "mindnode";
}

/** Children of `id` in sibling order. */
export function childrenOf(els: Els, order: ElementId[], id: ElementId): MindNodeElement[] {
  const out: MindNodeElement[] = [];
  for (const cid of order) {
    const e = els[cid];
    if (isMind(e) && e.parentId === id) out.push(e);
  }
  return out.sort((a, b) => a.index - b.index);
}

/** `id` and every node below it. */
export function subtree(els: Els, order: ElementId[], id: ElementId): ElementId[] {
  const kids = new Map<ElementId, ElementId[]>();
  for (const cid of order) {
    const e = els[cid];
    if (isMind(e) && e.parentId) {
      if (!kids.has(e.parentId)) kids.set(e.parentId, []);
      kids.get(e.parentId)!.push(cid);
    }
  }
  const out: ElementId[] = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    out.push(cur);
    for (const k of kids.get(cur) ?? []) stack.push(k);
  }
  return out;
}

export function levelOf(els: Els, el: MindNodeElement): number {
  let n = 0;
  let cur: BoardElement | undefined = el;
  while (isMind(cur) && cur.parentId) {
    n++;
    cur = els[cur.parentId];
    if (n > 200) break;
  }
  return n;
}

/** Room an icon takes before a node's text: a square the size of a line, plus a small gap. */
export const mindIconSpace = (f: TextStyle) => Math.round(f.size * 1.25) + 6;

/** Size of a node for its text, level and optional icon. */
export function nodeSize(text: string, level: number, icon = false): { w: number; h: number } {
  const f = mindFont(level);
  const pad = level === 0 ? MIND_PAD.root : MIND_PAD.node;
  const tw = Math.min(MIND_MAX_W, Math.max(level === 0 ? 72 : 24, textWidth(text || " ", f)));
  const th = Math.max(f.size * LINE_HEIGHT, textHeight(text || " ", tw + 1, f));
  return { w: Math.ceil(tw + pad.x * 2 + 1 + (icon ? mindIconSpace(f) : 0)), h: Math.ceil(th + pad.y * 2) };
}

export type Patch = Partial<MindNodeElement>;

/**
 * Tidy tree layout, growing to the right of the root. The root stays where it is; every
 * subtree is centred on its parent and siblings never overlap.
 */
export function layoutMindMap(els: Els, order: ElementId[], rootId: ElementId): Map<ElementId, Patch> {
  const root = els[rootId];
  const out = new Map<ElementId, Patch>();
  if (!isMind(root)) return out;
  const kids = new Map<ElementId, MindNodeElement[]>();
  for (const cid of order) {
    const e = els[cid];
    if (isMind(e) && e.rootId === rootId && e.parentId) {
      if (!kids.has(e.parentId)) kids.set(e.parentId, []);
      kids.get(e.parentId)!.push(e);
    }
  }
  for (const list of kids.values()) list.sort((a, b) => a.index - b.index);

  const size = new Map<ElementId, { w: number; h: number }>();
  const block = new Map<ElementId, number>();
  const measure = (n: MindNodeElement, level: number): number => {
    const s = nodeSize(n.text, level, !!n.icon);
    size.set(n.id, s);
    const children = n.collapsed ? [] : (kids.get(n.id) ?? []);
    let total = 0;
    children.forEach((c, i) => {
      total += measure(c, level + 1) + (i > 0 ? MIND_GAP_Y : 0);
    });
    if (n.collapsed) for (const c of kids.get(n.id) ?? []) measureHidden(c, level + 1);
    const h = Math.max(s.h, total);
    block.set(n.id, h);
    return h;
  };
  const measureHidden = (n: MindNodeElement, level: number) => {
    size.set(n.id, nodeSize(n.text, level, !!n.icon));
    for (const c of kids.get(n.id) ?? []) measureHidden(c, level + 1);
  };
  measure(root, 0);

  const place = (
    n: MindNodeElement,
    x: number,
    cy: number,
    level: number,
    colour: string,
    hidden: boolean,
    anchor: Point | null,
  ) => {
    const s = size.get(n.id)!;
    const y = cy - s.h / 2;
    const hiddenCount = n.collapsed ? countDescendants(n.id) : 0;
    const patch: Patch = { x, y, w: s.w, h: s.h, font: mindFont(level), colour, hidden, anchor, hiddenCount };
    out.set(n.id, patch);
    const children = kids.get(n.id) ?? [];
    const childX = x + s.w + MIND_GAP_X;
    // branches leave from just after the label, at text mid-height
    const from = { x: x + s.w, y: cy };
    if (n.collapsed || hidden) {
      for (const c of children) hideAll(c, from, level + 1, level === 0 ? BRANCH_COLOURS[0]! : colour);
      return;
    }
    let top = cy - block.get(n.id)! / 2 + Math.max(0, (block.get(n.id)! - sumBlocks(children)) / 2);
    children.forEach((c, i) => {
      const bh = block.get(c.id)!;
      const ccol = level === 0 ? BRANCH_COLOURS[i % BRANCH_COLOURS.length]! : colour;
      place(c, childX, top + bh / 2, level + 1, ccol, false, from);
      top += bh + MIND_GAP_Y;
    });
  };
  const countDescendants = (id: ElementId): number =>
    (kids.get(id) ?? []).reduce((a, c) => a + 1 + countDescendants(c.id), 0);
  const sumBlocks = (cs: MindNodeElement[]) =>
    cs.reduce((a, c, i) => a + block.get(c.id)! + (i > 0 ? MIND_GAP_Y : 0), 0);
  const hideAll = (n: MindNodeElement, at: Point, level: number, colour: string) => {
    const s = size.get(n.id) ?? { w: 0, h: 0 };
    out.set(n.id, {
      x: at.x,
      y: at.y - s.h / 2,
      w: s.w,
      h: s.h,
      hidden: true,
      font: mindFont(level),
      colour,
      anchor: at,
    });
    for (const c of kids.get(n.id) ?? []) hideAll(c, at, level + 1, colour);
  };
  // the root keeps its left edge and vertical centre
  place(root, root.x, root.y + root.h / 2, 0, root.colour, false, null);
  return out;
}

/** Strip layout patches that change nothing (keeps undo history small). */
export function changedOnly(els: Els, patches: Map<ElementId, Patch>): Map<ElementId, Patch> {
  const out = new Map<ElementId, Patch>();
  for (const [id, p] of patches) {
    const e = els[id] as unknown as Record<string, unknown> | undefined;
    if (!e) continue;
    const diff: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(p)) if (JSON.stringify(e[k]) !== JSON.stringify(v)) diff[k] = v;
    if (Object.keys(diff).length) out.set(id, diff as Patch);
  }
  return out;
}
