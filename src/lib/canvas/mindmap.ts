import { worldRectToScreen, worldToScreen, type Camera } from "./camera";
import { rectContainsPoint } from "./geometry";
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

export type MindSide = "left" | "right";

export function mindSideOf(el: MindNodeElement): MindSide {
  return el.side === "left" ? "left" : "right";
}

/** The fold circle after a node's label: count when collapsed (r 8), ring on hover when open (r 5.5). */
export function mindToggle(el: MindNodeElement): { x: number; y: number; r: number } {
  const r = el.collapsed ? 8 : 5.5;
  const x = el.side === "left" ? el.x - MIND_STUB - r : el.x + el.w + MIND_STUB + r;
  return { x, y: el.y + el.h / 2, r };
}

/** Forgiving click target around a fold circle; the label itself stays available for editing. */
export function inMindToggle(el: MindNodeElement, p: Point, zoom: number): boolean {
  const t = mindToggle(el);
  const d = Math.hypot(p.x - t.x, p.y - t.y);
  if (d <= t.r) return true;
  if (el.side === "left") {
    if (p.x >= el.x && Math.abs(p.y - t.y) <= el.h / 2) return false;
  } else {
    if (p.x <= el.x + el.w && Math.abs(p.y - t.y) <= el.h / 2) return false;
  }
  // At least 11 screen pixels around the centre, but never reaching the next column when zoomed out.
  const radius = Math.max(t.r + 3 / zoom, Math.min(Math.max(t.r + 6 / zoom, 11 / zoom), 40));
  return d <= radius;
}

/** Continuous hover area from the label, across the gap, to the fold circle and a little beyond it. */
export function inMindTogglePath(el: MindNodeElement, p: Point, zoom: number): boolean {
  if (inMindToggle(el, p, zoom)) return true;
  const t = mindToggle(el);
  const pad = 4 / zoom;
  const vertical = Math.max(el.h / 2 + pad, Math.min(14 / zoom, el.h / 2 + MIND_GAP_Y / 2));
  if (el.side === "left") {
    const start = t.x - t.r - Math.max(6 / zoom, Math.min(8 / zoom, 30));
    return p.x >= start && p.x <= el.x + pad && Math.abs(p.y - t.y) <= vertical;
  }
  const end = t.x + t.r + Math.max(6 / zoom, Math.min(8 / zoom, 30));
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

/** Children of `id` in sibling order (optionally filtered to one side of a root). */
export function childrenOf(els: Els, order: ElementId[], id: ElementId, side?: MindSide): MindNodeElement[] {
  const out: MindNodeElement[] = [];
  for (const cid of order) {
    const e = els[cid];
    if (isMind(e) && e.parentId === id && (!side || mindSideOf(e) === side)) out.push(e);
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
 * Tidy bilateral tree layout: children with `side === "left"` grow to the left of the root,
 * others grow to the right. The root stays where it is; every subtree is centred on its parent
 * and siblings never overlap.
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
  const measureHidden = (n: MindNodeElement, level: number) => {
    size.set(n.id, nodeSize(n.text, level, !!n.icon));
    for (const c of kids.get(n.id) ?? []) measureHidden(c, level + 1);
  };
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

  // Measure root and its right & left subtrees independently
  const rootSize = nodeSize(root.text, 0, !!root.icon);
  size.set(root.id, rootSize);
  const allRootKids = kids.get(root.id) ?? [];
  const rightKids = allRootKids.filter((c) => mindSideOf(c) === "right");
  const leftKids = allRootKids.filter((c) => mindSideOf(c) === "left");
  if (root.collapsed) {
    for (const c of allRootKids) measureHidden(c, 1);
  } else {
    for (const c of allRootKids) measure(c, 1);
  }

  const countDescendants = (id: ElementId): number =>
    (kids.get(id) ?? []).reduce((a, c) => a + 1 + countDescendants(c.id), 0);
  const sumBlocks = (cs: MindNodeElement[]) =>
    cs.reduce((a, c, i) => a + block.get(c.id)! + (i > 0 ? MIND_GAP_Y : 0), 0);

  const hideAll = (n: MindNodeElement, at: Point, level: number, colour: string, side: MindSide) => {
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
      side,
    });
    for (const c of kids.get(n.id) ?? []) hideAll(c, at, level + 1, colour, side);
  };

  const placeSubtree = (
    n: MindNodeElement,
    x: number,
    cy: number,
    level: number,
    colour: string,
    side: MindSide,
    anchor: Point,
  ) => {
    const s = size.get(n.id)!;
    const y = cy - s.h / 2;
    const hiddenCount = n.collapsed ? countDescendants(n.id) : 0;
    const patch: Patch = {
      x,
      y,
      w: s.w,
      h: s.h,
      font: mindFont(level),
      colour,
      hidden: false,
      anchor,
      hiddenCount,
      side,
    };
    out.set(n.id, patch);
    const children = kids.get(n.id) ?? [];
    const from = side === "left" ? { x, y: cy } : { x: x + s.w, y: cy };
    if (n.collapsed) {
      for (const c of children) hideAll(c, from, level + 1, colour, side);
      return;
    }
    const totalH = sumBlocks(children);
    let top = cy - totalH / 2;
    for (const c of children) {
      const bh = block.get(c.id)!;
      const cs = size.get(c.id)!;
      const childX = side === "left" ? x - MIND_GAP_X - cs.w : x + s.w + MIND_GAP_X;
      placeSubtree(c, childX, top + bh / 2, level + 1, colour, side, from);
      top += bh + MIND_GAP_Y;
    }
  };

  // Root keeps its left edge and vertical centre
  const rootCy = root.y + root.h / 2;
  const rootY = rootCy - rootSize.h / 2;
  const rootHiddenCount = root.collapsed ? countDescendants(root.id) : 0;
  out.set(root.id, {
    x: root.x,
    y: rootY,
    w: rootSize.w,
    h: rootSize.h,
    font: mindFont(0),
    colour: root.colour,
    hidden: false,
    anchor: null,
    hiddenCount: rootHiddenCount,
    side: "right",
  });

  const fromRight = { x: root.x + rootSize.w, y: rootCy };
  const fromLeft = { x: root.x, y: rootCy };

  if (root.collapsed) {
    for (const c of rightKids) hideAll(c, fromRight, 1, BRANCH_COLOURS[0]!, "right");
    for (const c of leftKids) hideAll(c, fromLeft, 1, BRANCH_COLOURS[0]!, "left");
    return out;
  }

  // Place right-side main branches (preserve each branch's own colour across reorders, SPEC §11)
  let rTop = rootCy - sumBlocks(rightKids) / 2;
  rightKids.forEach((c, i) => {
    const bh = block.get(c.id)!;
    const ccol = c.colour || BRANCH_COLOURS[i % BRANCH_COLOURS.length]!;
    placeSubtree(c, root.x + rootSize.w + MIND_GAP_X, rTop + bh / 2, 1, ccol, "right", fromRight);
    rTop += bh + MIND_GAP_Y;
  });

  // Place left-side main branches (preserve each branch's own colour across reorders, SPEC §11)
  let lTop = rootCy - sumBlocks(leftKids) / 2;
  leftKids.forEach((c, i) => {
    const bh = block.get(c.id)!;
    const cs = size.get(c.id)!;
    const ccol = c.colour || BRANCH_COLOURS[(rightKids.length + i) % BRANCH_COLOURS.length]!;
    placeSubtree(c, root.x - MIND_GAP_X - cs.w, lTop + bh / 2, 1, ccol, "left", fromLeft);
    lTop += bh + MIND_GAP_Y;
  });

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

/** Quick-add indicator around a selected mind map node: child (outer side), child-left (root left), sibling (bottom). */
export type MindAddKind = "child" | "child-left" | "sibling";

/** Screen-space radii for mind map quick-add indicators. */
export const MIND_ADD_DOT_R = 4.5;
export const MIND_ADD_HOVER_R = 12;
export const MIND_ADD_HIT_R = 14;

/**
 * Screen-space centre of a selected mind map node's quick-add indicator.
 * - "child" sits on the outer growth side (right for root & right-side nodes, left for left-side nodes),
 *   positioned past the fold ring / count circle when the node has children on that side.
 * - "child-left" sits on the left side of a root node so maps can grow bilaterally.
 * - "sibling" sits centred below a non-root node (root nodes have no siblings).
 */
export function mindAddDotScreen(
  c: Camera,
  el: MindNodeElement,
  kind: MindAddKind,
  hasKids: boolean,
): Point | null {
  // SPEC §20: a collapsed selected node shows neither child nor sibling indicators
  if (el.collapsed) return null;
  const r = worldRectToScreen(c, el);
  if (kind === "sibling") {
    if (!el.parentId) return null;
    return { x: r.x + r.w / 2, y: r.y + r.h + 15 };
  }
  if (kind === "child-left") {
    if (el.parentId) return null;
    return { x: r.x - 14, y: r.y + r.h / 2 };
  }
  // "child"
  const isLeft = el.side === "left" && !!el.parentId;
  if (hasKids || el.collapsed) {
    const t = mindToggle(el);
    const ts = worldToScreen(c, t);
    const offset = t.r * c.zoom + 18;
    return { x: isLeft ? ts.x - offset : ts.x + offset, y: r.y + r.h / 2 };
  }
  return { x: isLeft ? r.x - 14 : r.x + r.w + 14, y: r.y + r.h / 2 };
}

/** Prospective attachment while dragging a mind map branch. */
export interface MindDropTarget {
  parentId: ElementId;
  rootId: ElementId;
  side: MindSide;
  insertAt: number;
  siblingIndex: number;
  colour: string;
  from: Point;
  to: Point;
  fromRoot: boolean;
}

/** Maximum world-space distance from an attachment slot before dropping detaches into a new mind map. */
// Matches Whimsical reference (33a-33c): 142px stays attached, 172px detaches.
export const MIND_DETACH_DISTANCE = 160;

/**
 * Finds the best parent, side, and sibling slot for a dragged mind map branch, or null if it is
 * far enough from every other node that dropping should detach it into its own mind map.
 */
export function findMindDropTarget(
  els: Els,
  order: ElementId[],
  branchIds: ReadonlySet<ElementId>,
  dragRect: { x: number; y: number; w: number; h: number },
  pointerWorld: Point,
): MindDropTarget | null {
  const kidsByParent = new Map<ElementId, MindNodeElement[]>();
  const candidates: MindNodeElement[] = [];
  for (const cid of order) {
    const e = els[cid];
    if (!isMind(e) || e.hidden || branchIds.has(cid)) continue;
    candidates.push(e);
    if (e.parentId && !branchIds.has(e.parentId)) {
      if (!kidsByParent.has(e.parentId)) kidsByParent.set(e.parentId, []);
      kidsByParent.get(e.parentId)!.push(e);
    }
  }
  for (const list of kidsByParent.values()) list.sort((a, b) => a.index - b.index);

  const dragCy = dragRect.y + dragRect.h / 2;
  const dragLeftCenter: Point = { x: dragRect.x, y: dragCy };
  const dragRightCenter: Point = { x: dragRect.x + dragRect.w, y: dragCy };

  let best: { dist: number; target: MindDropTarget } | null = null;

  for (const cand of candidates) {
    const fromRoot = !cand.parentId;
    const sides: MindSide[] = fromRoot ? ["right", "left"] : [mindSideOf(cand)];

    for (const side of sides) {
      const allKids = kidsByParent.get(cand.id) ?? [];
      const kids = fromRoot ? allKids.filter((k) => mindSideOf(k) === side) : allKids;
      const from: Point =
        side === "left"
          ? { x: cand.x, y: cand.y + cand.h / 2 }
          : { x: cand.x + cand.w, y: cand.y + cand.h / 2 };
      const slotX = side === "left" ? cand.x - MIND_GAP_X : cand.x + cand.w + MIND_GAP_X;
      const edgePt = side === "left" ? dragRightCenter : dragLeftCenter;

      // On a root node, direct hit chooses left/right side based on pointer X relative to root centre.
      const pointerOnCand = rectContainsPoint(cand, pointerWorld);
      const rootSideMatches =
        !fromRoot ||
        (side === "left" ? pointerWorld.x < cand.x + cand.w / 2 : pointerWorld.x >= cand.x + cand.w / 2);
      const directHit = pointerOnCand && rootSideMatches;

      let insertAt: number;
      let siblingIndex: number;
      let slotY: number;
      let dist: number;

      if (kids.length === 0 || cand.collapsed) {
        insertAt = kids.length;
        siblingIndex = (kids[kids.length - 1]?.index ?? 0) + 1;
        slotY = from.y;
        if (directHit) {
          dist = -1;
        } else {
          const minX = Math.min(from.x, slotX);
          const maxX = Math.max(from.x, slotX);
          const cx = Math.max(minX, Math.min(maxX, edgePt.x));
          const dSeg = Math.hypot(edgePt.x - cx, edgePt.y - slotY);
          const dPtr = Math.hypot(pointerWorld.x - cx, pointerWorld.y - slotY);
          dist = Math.min(dSeg, dPtr);
        }
      } else {
        const refY = directHit ? pointerWorld.y : edgePt.y;
        insertAt = kids.findIndex((k) => refY < k.y + k.h / 2);
        if (insertAt === -1) insertAt = kids.length;

        if (insertAt === 0) {
          siblingIndex = kids[0]!.index - 1;
          slotY = kids[0]!.y - MIND_GAP_Y / 2;
        } else if (insertAt === kids.length) {
          siblingIndex = kids[kids.length - 1]!.index + 1;
          slotY = kids[kids.length - 1]!.y + kids[kids.length - 1]!.h + MIND_GAP_Y / 2;
        } else {
          const prev = kids[insertAt - 1]!;
          const next = kids[insertAt]!;
          siblingIndex = (prev.index + next.index) / 2;
          slotY = (prev.y + prev.h + next.y) / 2;
        }

        if (directHit) {
          dist = -1;
        } else {
          const bandTop = kids[0]!.y - MIND_GAP_Y;
          const bandBottom = kids[kids.length - 1]!.y + kids[kids.length - 1]!.h + MIND_GAP_Y;
          const clampedY = Math.max(bandTop, Math.min(bandBottom, edgePt.y));
          const dCol = Math.hypot(edgePt.x - slotX, edgePt.y - clampedY);
          const dSlot = Math.hypot(edgePt.x - slotX, edgePt.y - slotY);
          dist = Math.min(dCol, dSlot);
        }
      }

      if (dist > MIND_DETACH_DISTANCE) continue;
      const rightCount = fromRoot ? allKids.filter((k) => mindSideOf(k) === "right").length : 0;
      const colour = fromRoot
        ? BRANCH_COLOURS[((side === "left" ? rightCount : 0) + insertAt) % BRANCH_COLOURS.length]!
        : cand.colour;
      const target: MindDropTarget = {
        parentId: cand.id,
        rootId: cand.rootId,
        side,
        insertAt,
        siblingIndex,
        colour,
        from,
        to: edgePt,
        fromRoot,
      };
      if (!best || dist < best.dist - 0.5) {
        best = { dist, target };
      }
    }
  }

  return best?.target ?? null;
}
