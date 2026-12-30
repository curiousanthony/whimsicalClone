import type { Rect } from "./types";

/** A guide line shown while an object snaps to another one (world coordinates). */
export interface Guide {
  axis: "x" | "y";
  /** x for vertical guides, y for horizontal ones */
  at: number;
  from: number;
  to: number;
  /** Equal-spacing measurement (Figma-style): drawn with end ticks across the gap. */
  spacing?: boolean;
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: Guide[];
}

const xs = (r: Rect) => [r.x, r.x + r.w / 2, r.x + r.w];
const ys = (r: Rect) => [r.y, r.y + r.h / 2, r.y + r.h];

/**
 * Snaps a moving box to the edges and centres of nearby boxes.
 * Returns the correction to add to the movement and the guides to draw.
 * `threshold` is in world units (pass 6 / zoom for 6 screen pixels).
 */
export function snapToObjects(moving: Rect, others: Rect[], threshold: number): SnapResult {
  let bestX: { d: number; delta: number; at: number } | null = null;
  let bestY: { d: number; delta: number; at: number } | null = null;
  const mx = xs(moving);
  const my = ys(moving);
  for (const o of others) {
    for (const ox of xs(o))
      for (const m of mx) {
        const d = Math.abs(ox - m);
        if (d <= threshold && (!bestX || d < bestX.d)) bestX = { d, delta: ox - m, at: ox };
      }
    for (const oy of ys(o))
      for (const m of my) {
        const d = Math.abs(oy - m);
        if (d <= threshold && (!bestY || d < bestY.d)) bestY = { d, delta: oy - m, at: oy };
      }
  }
  const dx = bestX?.delta ?? 0;
  const dy = bestY?.delta ?? 0;
  const moved = { x: moving.x + dx, y: moving.y + dy, w: moving.w, h: moving.h };
  const guides: Guide[] = [];
  const eps = 0.5;
  if (bestX) {
    let from = moved.y,
      to = moved.y + moved.h;
    for (const o of others)
      if (xs(o).some((v) => Math.abs(v - bestX!.at) < eps)) {
        from = Math.min(from, o.y);
        to = Math.max(to, o.y + o.h);
      }
    guides.push({ axis: "x", at: bestX.at, from, to });
  }
  if (bestY) {
    let from = moved.x,
      to = moved.x + moved.w;
    for (const o of others)
      if (ys(o).some((v) => Math.abs(v - bestY!.at) < eps)) {
        from = Math.min(from, o.x);
        to = Math.max(to, o.x + o.w);
      }
    guides.push({ axis: "y", at: bestY.at, from, to });
  }
  return { dx, dy, guides };
}

const EPS = 0.01;

interface Gap {
  /** gap start (right/bottom edge of the first box) */
  a: number;
  /** gap end (left/top edge of the second box) */
  b: number;
  size: number;
  first: Rect;
  second: Rect;
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 - EPS && b0 < a1 - EPS;

/** Gaps between boxes that follow each other along one axis (nothing in between on the cross axis). */
function gapsAlong(boxes: Rect[], horizontal: boolean): Gap[] {
  const start = (r: Rect) => (horizontal ? r.x : r.y);
  const end = (r: Rect) => (horizontal ? r.x + r.w : r.y + r.h);
  const c0 = (r: Rect) => (horizontal ? r.y : r.x);
  const c1 = (r: Rect) => (horizontal ? r.y + r.h : r.x + r.w);
  const sorted = [...boxes].sort((p, q) => start(p) - start(q));
  const out: Gap[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!;
    // nearest following box that shares the cross-axis band
    let best: Rect | null = null;
    for (let j = 0; j < sorted.length; j++) {
      const b = sorted[j]!;
      if (b === a || start(b) < end(a) - EPS) continue;
      if (!overlap(c0(a), c1(a), c0(b), c1(b))) continue;
      if (!best || start(b) < start(best)) best = b;
    }
    if (best && start(best) - end(a) > EPS) {
      // skip if another box sits inside the gap band between them
      const blocked = sorted.some(
        (o) =>
          o !== a &&
          o !== best &&
          start(o) >= end(a) - EPS &&
          end(o) <= start(best) + EPS &&
          overlap(Math.max(c0(a), c0(best)), Math.min(c1(a), c1(best)), c0(o), c1(o)),
      );
      if (!blocked)
        out.push({ a: end(a), b: start(best), size: start(best) - end(a), first: a, second: best });
    }
  }
  return out;
}

/** Equal-spacing gaps for the geometry seen during previous placement previews. */
export interface SpacingCache {
  boxes?: Rect[];
  horizontal?: Gap[];
  vertical?: Gap[];
}

function cachedGaps(boxes: Rect[], horizontal: boolean, cache?: SpacingCache): Gap[] {
  if (!cache) return gapsAlong(boxes, horizontal);
  const prev = cache.boxes;
  const same =
    prev !== undefined &&
    prev.length === boxes.length &&
    boxes.every((b, i) => {
      const p = prev[i]!;
      return p.x === b.x && p.y === b.y && p.w === b.w && p.h === b.h;
    });
  if (!same) {
    cache.boxes = boxes.map(({ x, y, w, h }) => ({ x, y, w, h }));
    cache.horizontal = undefined;
    cache.vertical = undefined;
  }
  const key = horizontal ? "horizontal" : "vertical";
  return (cache[key] ??= gapsAlong(cache.boxes!, horizontal));
}

interface SpacingHit {
  d: number;
  delta: number;
  marks: Guide[];
}

function spacingOnAxis(
  moving: Rect,
  others: Rect[],
  threshold: number,
  horizontal: boolean,
  cache?: SpacingCache,
): SpacingHit | null {
  const start = (r: Rect) => (horizontal ? r.x : r.y);
  const end = (r: Rect) => (horizontal ? r.x + r.w : r.y + r.h);
  const size = (r: Rect) => (horizontal ? r.w : r.h);
  const c0 = (r: Rect) => (horizontal ? r.y : r.x);
  const c1 = (r: Rect) => (horizontal ? r.y + r.h : r.x + r.w);
  const crossMid = (rs: Rect[]) => {
    const lo = Math.max(...rs.map(c0));
    const hi = Math.min(...rs.map(c1));
    if (lo < hi) return (lo + hi) / 2;
    return (Math.min(...rs.map(c0)) + Math.max(...rs.map(c1))) / 2;
  };
  const mark = (a: number, b: number, rs: Rect[]): Guide => ({
    axis: horizontal ? "y" : "x",
    at: crossMid(rs),
    from: a,
    to: b,
    spacing: true,
  });
  let best: SpacingHit | null = null;
  const consider = (delta: number, marks: Guide[]) => {
    const d = Math.abs(delta);
    if (d <= threshold && (!best || d < best.d - EPS)) best = { d, delta, marks };
  };
  const gaps = cachedGaps(others, horizontal, cache);
  // neighbours of the moving box on each side, sharing its cross band
  const before = others
    .filter((o) => end(o) <= start(moving) + threshold && overlap(c0(o), c1(o), c0(moving), c1(moving)))
    .sort((p, q) => end(q) - end(p))[0];
  const after = others
    .filter((o) => start(o) >= end(moving) - threshold && overlap(c0(o), c1(o), c0(moving), c1(moving)))
    .sort((p, q) => start(p) - start(q))[0];

  // 1. same gap as an existing gap between two other boxes
  for (const g of gaps) {
    if (before) {
      const delta = end(before) + g.size - start(moving);
      consider(delta, [
        mark(g.a, g.b, [g.first, g.second]),
        mark(end(before), end(before) + g.size, [before, moving]),
      ]);
    }
    if (after) {
      const delta = start(after) - g.size - size(moving) - start(moving);
      consider(delta, [
        mark(g.a, g.b, [g.first, g.second]),
        mark(start(after) - g.size, start(after), [after, moving]),
      ]);
    }
  }

  // 2. centred between two boxes: equal gaps on both sides of the moving box
  if (before && after) {
    const room = start(after) - end(before);
    const gap = (room - size(moving)) / 2;
    if (gap > EPS) {
      const target = end(before) + gap;
      const delta = target - start(moving);
      consider(delta, [
        mark(end(before), target, [before, moving]),
        mark(target + size(moving), start(after), [after, moving]),
      ]);
    }
  }

  return best;
}

/**
 * Equal-spacing snapping (Figma-style). Snaps the moving box so the gap to its neighbour equals
 * the gap between two other boxes, or so it is centred between its two neighbours.
 * Returns corrections and the spacing measurements to draw.
 */
export function snapSpacing(
  moving: Rect,
  others: Rect[],
  threshold: number,
  cache?: SpacingCache,
): { dx: number; dy: number; guides: Guide[]; snappedX: boolean; snappedY: boolean } {
  const hx = spacingOnAxis(moving, others, threshold, true, cache);
  const vy = spacingOnAxis(moving, others, threshold, false, cache);
  return {
    dx: hx?.delta ?? 0,
    dy: vy?.delta ?? 0,
    guides: [...(hx?.marks ?? []), ...(vy?.marks ?? [])],
    snappedX: !!hx,
    snappedY: !!vy,
  };
}
