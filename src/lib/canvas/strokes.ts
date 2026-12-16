/**
 * Freehand strokes for drawing mode (spec §1.7): smooth, pressure-like outlines.
 * Points are stored relative to the stroke's bounding box, so moving a stroke only changes x/y
 * and resizing scales the points with the box.
 */
import { newId } from "./ids";
import { defaultStyle } from "./style";
import type { Point, Rect, StrokeElement } from "./types";

export type DrawPen = "marker" | "highlighter";

/** Stroke widths in world px: [thin, thick]. */
export const STROKE_WIDTHS: Record<DrawPen, [number, number]> = {
  marker: [3, 7],
  highlighter: [14, 26],
};
export const HIGHLIGHTER_OPACITY = 0.38;
/** Eraser reach in screen px. */
export const ERASER_RADIUS = 8;

export interface StrokePoint {
  x: number;
  y: number;
  /** 0..1; speed-based for a mouse, the pen's own pressure for a stylus. */
  p: number;
}

export function makeStroke(pen: DrawPen, colour: string, size: number, pts: StrokePoint[]): StrokeElement {
  const pad = size;
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  const w = Math.max(1, Math.max(...xs) - Math.min(...xs) + pad * 2);
  const h = Math.max(1, Math.max(...ys) - Math.min(...ys) + pad * 2);
  return {
    id: newId("e"),
    type: "stroke",
    x,
    y,
    w,
    h,
    rotation: 0,
    groupIds: [],
    locked: false,
    pen,
    size,
    pts: pts.map((q) => [round(q.x - x), round(q.y - y), round(q.p)]),
    style: { ...defaultStyle(), fill: colour, stroke: colour, strokeStyle: "none" },
  };
}
const round = (v: number) => Math.round(v * 10) / 10;

/** World-space centre line of a stroke, scaled to its current box. */
export function strokePoints(el: StrokeElement): StrokePoint[] {
  return el.pts.map(([px, py, p]) => ({ x: el.x + px, y: el.y + py, p }));
}

/** Scales the stored points when a stroke is resized (old box -> new box). */
export function scaleStroke(pts: StrokeElement["pts"], from: Rect, to: Rect): StrokeElement["pts"] {
  const sx = from.w > 0 ? to.w / from.w : 1;
  const sy = from.h > 0 ? to.h / from.h : 1;
  return pts.map(([px, py, p]) => [round(px * sx), round(py * sy), p]);
}

/** Pressure from pointer speed: slow strokes are thicker. Smoothed by the caller. */
export function speedPressure(dist: number, dtMs: number, prev: number): number {
  const v = dist / Math.max(1, dtMs); // px per ms
  const target = Math.max(0.25, Math.min(1, 1 - v / 2.2));
  return prev + (target - prev) * 0.35;
}

/** Removes near-duplicate samples and averages neighbours to take the jitter out. */
export function smoothPoints(pts: StrokePoint[]): StrokePoint[] {
  const kept: StrokePoint[] = [];
  for (const q of pts) {
    const last = kept[kept.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.y - last.y) >= 1.2) kept.push(q);
  }
  if (kept.length < 3) return kept;
  return kept.map((q, i) => {
    if (i === 0 || i === kept.length - 1) return q;
    const a = kept[i - 1]!;
    const b = kept[i + 1]!;
    return { x: (a.x + 2 * q.x + b.x) / 4, y: (a.y + 2 * q.y + b.y) / 4, p: (a.p + 2 * q.p + b.p) / 4 };
  });
}

/** Radius at a point: marker tapers with pressure, highlighter keeps a constant chisel width. */
function radiusAt(el: Pick<StrokeElement, "pen" | "size">, p: number): number {
  if (el.pen === "highlighter") return el.size / 2;
  return (el.size / 2) * (0.45 + 0.75 * p);
}

/**
 * Outline polygon of a stroke (world coordinates), as a list of points around it.
 * A single point becomes a dot.
 */
export function strokeOutline(el: Pick<StrokeElement, "pen" | "size">, pts: StrokePoint[]): Point[] | null {
  if (pts.length === 0) return null;
  if (pts.length === 1 || pts.every((q) => Math.hypot(q.x - pts[0]!.x, q.y - pts[0]!.y) < 0.5)) {
    const r = radiusAt(el, pts[0]!.p) * 1.1;
    const c = pts[0]!;
    const dot: Point[] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      dot.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
    }
    return dot;
  }
  const left: Point[] = [];
  const right: Point[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)]!;
    const next = pts[Math.min(n - 1, i + 1)]!;
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const r = radiusAt(el, pts[i]!.p);
    left.push({ x: pts[i]!.x - dy * r, y: pts[i]!.y + dx * r });
    right.push({ x: pts[i]!.x + dy * r, y: pts[i]!.y - dx * r });
  }
  // rounded caps
  const cap = (centre: StrokePoint, from: Point, to: Point, dir: Point): Point[] => {
    const r = Math.hypot(from.x - centre.x, from.y - centre.y);
    const a0 = Math.atan2(from.y - centre.y, from.x - centre.x);
    const a1 = Math.atan2(to.y - centre.y, to.x - centre.x);
    void dir;
    let d = a1 - a0;
    while (d <= -Math.PI) d += Math.PI * 2;
    while (d > Math.PI) d -= Math.PI * 2;
    const out: Point[] = [];
    for (let k = 1; k < 6; k++) {
      const a = a0 + (d * k) / 6;
      out.push({ x: centre.x + Math.cos(a) * r, y: centre.y + Math.sin(a) * r });
    }
    return out;
  };
  const startCap = cap(pts[0]!, left[0]!, right[0]!, pts[0]!);
  const endCap = cap(pts[n - 1]!, right[n - 1]!, left[n - 1]!, pts[n - 1]!);
  return [...left, ...endCap, ...right.reverse(), ...startCap];
}

/** Draws the outline as a smooth closed curve through the midpoints of its edges. */
export function fillOutline(ctx: CanvasRenderingContext2D, outline: Point[]) {
  const n = outline.length;
  if (n < 3) return;
  ctx.beginPath();
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  let m = mid(outline[n - 1]!, outline[0]!);
  ctx.moveTo(m.x, m.y);
  for (let i = 0; i < n; i++) {
    const cur = outline[i]!;
    m = mid(cur, outline[(i + 1) % n]!);
    ctx.quadraticCurveTo(cur.x, cur.y, m.x, m.y);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawStroke(ctx: CanvasRenderingContext2D, el: StrokeElement, live?: StrokePoint[]) {
  const pts = live ?? strokePoints(el);
  ctx.save();
  ctx.fillStyle = el.style.fill;
  if (el.pen === "highlighter") {
    ctx.globalAlpha = el.style.opacity * HIGHLIGHTER_OPACITY;
    ctx.globalCompositeOperation = "multiply";
  }
  const outline = strokeOutline(el, smoothPoints(pts));
  if (outline) fillOutline(ctx, outline);
  ctx.restore();
}

const segDist = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

/** Distance from a point to a stroke's centre line. */
export function distToStroke(el: StrokeElement, p: Point): number {
  const pts = strokePoints(el);
  if (pts.length === 1) return Math.hypot(p.x - pts[0]!.x, p.y - pts[0]!.y);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, segDist(p, pts[i - 1]!, pts[i]!));
  return best;
}

/** Whether the segment a->b comes within r of the stroke (eraser sweep between two samples). */
export function strokeHitBySweep(el: StrokeElement, a: Point, b: Point, r: number): boolean {
  const reach = r + el.size / 2;
  const pts = strokePoints(el);
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(2, r)));
  for (let k = 0; k <= steps; k++) {
    const q = { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps };
    if (pts.length === 1 && Math.hypot(q.x - pts[0]!.x, q.y - pts[0]!.y) <= reach) return true;
    for (let i = 1; i < pts.length; i++) if (segDist(q, pts[i - 1]!, pts[i]!) <= reach) return true;
  }
  return false;
}

/**
 * Shape recognition for the drawing toolbar toggle: turns a freehand marker stroke into a
 * clean rectangle, oval or diamond when it is a closed loop that matches one of them,
 * Returns null for open strokes and anything that does not match.
 */
export interface Recognised {
  kind: "rect" | "oval" | "diamond";
  rect: Rect;
}

export function recogniseShape(pts: StrokePoint[]): Recognised | null {
  if (pts.length < 6) return null;
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const w = x1 - x0,
    h = y1 - y0;
  const diag = Math.hypot(w, h);
  if (diag < 24) return null;
  const first = pts[0]!,
    last = pts[pts.length - 1]!;
  const gap = Math.hypot(last.x - first.x, last.y - first.y);

  // Open strokes (lines, arrows, writing) stay freehand.
  if (gap > diag * 0.3) return null;
  if (w < 12 || h < 12) return null;

  // closed loop: score distance to rectangle edges, ellipse and diamond edges (normalised)
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  let rectErr = 0,
    ovalErr = 0,
    diaErr = 0;
  for (const q of pts) {
    const nx = (q.x - cx) / (w / 2),
      ny = (q.y - cy) / (h / 2);
    rectErr += Math.abs(1 - Math.max(Math.abs(nx), Math.abs(ny)));
    ovalErr += Math.abs(1 - Math.hypot(nx, ny));
    diaErr += Math.abs(1 - (Math.abs(nx) + Math.abs(ny)));
  }
  const n = pts.length;
  const scores: [Recognised["kind"], number][] = [
    ["rect", rectErr / n],
    ["oval", ovalErr / n],
    ["diamond", diaErr / n],
  ];
  scores.sort((a, b) => a[1] - b[1]);
  const [kind, err] = scores[0]!;
  if (err > 0.16) return null;
  return { kind, rect: { x: x0, y: y0, w, h } };
}
