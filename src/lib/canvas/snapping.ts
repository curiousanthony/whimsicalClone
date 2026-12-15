import type { Rect } from "./types";

/** A guide line shown while an object snaps to another one (world coordinates). */
export interface Guide {
  axis: "x" | "y";
  /** x for vertical guides, y for horizontal ones */
  at: number;
  from: number;
  to: number;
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
