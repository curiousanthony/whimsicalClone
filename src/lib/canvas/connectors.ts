import type {
  BoardElement,
  ConnectorElement,
  ConnectorEnd,
  ElementId,
  Point,
  Rect,
  Routing,
  Side,
} from "./types";

/** Gap between an attached end and the element's outline, and the stub length before the first bend. */
export const END_GAP = 3;
const STUB = 20;

const DIR: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

export function sidePoint(r: Rect, side: Side, gap = END_GAP): Point {
  switch (side) {
    case "top":
      return { x: r.x + r.w / 2, y: r.y - gap };
    case "bottom":
      return { x: r.x + r.w / 2, y: r.y + r.h + gap };
    case "left":
      return { x: r.x - gap, y: r.y + r.h / 2 };
    case "right":
      return { x: r.x + r.w + gap, y: r.y + r.h / 2 };
  }
}

const centre = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Side of `r` that faces point `p`. */
export function facingSide(r: Rect, p: Point): Side {
  const c = centre(r);
  const dx = (p.x - c.x) / Math.max(1, r.w);
  const dy = (p.y - c.y) / Math.max(1, r.h);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

/** Nearest side of `r` to point `p` (used when dropping an end on an element). */
export function nearestSide(r: Rect, p: Point): Side {
  const d: [Side, number][] = [
    ["top", Math.abs(p.y - r.y)],
    ["bottom", Math.abs(p.y - (r.y + r.h))],
    ["left", Math.abs(p.x - r.x)],
    ["right", Math.abs(p.x - (r.x + r.w))],
  ];
  d.sort((a, b) => a[1] - b[1]);
  return d[0]![0];
}

interface Resolved {
  p: Point;
  dir: Point | null;
  side: Side | null;
}

/**
 * Automatic sides for two attached ends. Elements side by side or stacked face each other;
 * diagonal neighbours get an L-shaped route: out horizontally, in from the top or bottom.
 */
export function autoSides(a: Rect, b: Rect): [Side, Side] {
  const ca = centre(a);
  const cb = centre(b);
  const gapX = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const gapY = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  if (gapX > 0 && gapY > 0) {
    const out: Side = cb.x > ca.x ? "right" : "left";
    const into: Side = cb.y > ca.y ? "top" : "bottom";
    return [out, into];
  }
  if (gapX >= gapY) return cb.x > ca.x ? ["right", "left"] : ["left", "right"];
  return cb.y > ca.y ? ["bottom", "top"] : ["top", "bottom"];
}

function resolveEnd(
  end: ConnectorEnd,
  other: ConnectorEnd,
  els: Record<ElementId, BoardElement>,
  first: boolean,
): Resolved {
  const el = end.id ? els[end.id] : undefined;
  if (!el) return { p: { x: end.x, y: end.y }, dir: null, side: null };
  const o = other.id ? els[other.id] : undefined;
  let side = end.side;
  if (!side) {
    if (o && !other.side) side = autoSides(first ? el : o, first ? o : el)[first ? 0 : 1];
    else if (o && other.side) {
      // the other end is pinned: face the point it leaves from
      side = facingSide(el, sidePoint(o, other.side, 0));
    } else side = facingSide(el, { x: other.x, y: other.y });
  }
  return { p: sidePoint(el, side), dir: DIR[side], side };
}

/** Computes the routed points of a connector from its ends and the elements they attach to. */
export function routeConnector(
  c: Pick<ConnectorElement, "start" | "end" | "routing">,
  els: Record<ElementId, BoardElement>,
): Point[] {
  const a = resolveEnd(c.start, c.end, els, true);
  const b = resolveEnd(c.end, c.start, els, false);
  return route(a, b, c.routing);
}

function inferDir(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
}

function route(a: Resolved, b: Resolved, routing: Routing): Point[] {
  const s = a.p;
  const e = b.p;
  if (routing === "straight") return [s, e];
  const ds = a.dir ?? inferDir(s, e);
  const de = b.dir ?? inferDir(e, s);
  if (routing === "curved") {
    const k = Math.max(30, Math.hypot(e.x - s.x, e.y - s.y) * 0.4);
    return [s, { x: s.x + ds.x * k, y: s.y + ds.y * k }, { x: e.x + de.x * k, y: e.y + de.y * k }, e];
  }
  return simplify(elbow(s, ds, e, de));
}

/** Orthogonal route with at most a few bends: leaves and enters each element along its side's normal. */
function elbow(s: Point, ds: Point, e: Point, de: Point): Point[] {
  const sh = ds.x !== 0;
  const eh = de.x !== 0;
  const s1 = { x: s.x + ds.x * STUB, y: s.y + ds.y * STUB };
  const e1 = { x: e.x + de.x * STUB, y: e.y + de.y * STUB };
  if (sh && eh) {
    // both horizontal
    const forward = (e.x - s.x) * ds.x > STUB && ds.x === -de.x;
    if (forward) {
      const mx = (s.x + e.x) / 2;
      return [s, { x: mx, y: s.y }, { x: mx, y: e.y }, e];
    }
    const my = (s.y + e.y) / 2;
    const x1 = ds.x === de.x ? (ds.x > 0 ? Math.max(s1.x, e1.x) : Math.min(s1.x, e1.x)) : s1.x;
    const x2 = ds.x === de.x ? x1 : e1.x;
    if (ds.x === de.x) return [s, { x: x1, y: s.y }, { x: x1, y: e.y }, e];
    return [s, { x: x1, y: s.y }, { x: x1, y: my }, { x: x2, y: my }, { x: x2, y: e.y }, e];
  }
  if (!sh && !eh) {
    const forward = (e.y - s.y) * ds.y > STUB && ds.y === -de.y;
    if (forward) {
      const my = (s.y + e.y) / 2;
      return [s, { x: s.x, y: my }, { x: e.x, y: my }, e];
    }
    const mx = (s.x + e.x) / 2;
    const y1 = ds.y === de.y ? (ds.y > 0 ? Math.max(s1.y, e1.y) : Math.min(s1.y, e1.y)) : s1.y;
    const y2 = ds.y === de.y ? y1 : e1.y;
    if (ds.y === de.y) return [s, { x: s.x, y: y1 }, { x: e.x, y: y1 }, e];
    return [s, { x: s.x, y: y1 }, { x: mx, y: y1 }, { x: mx, y: y2 }, { x: e.x, y: y2 }, e];
  }
  // one horizontal, one vertical: a single bend when it goes the right way
  const corner = sh ? { x: e.x, y: s.y } : { x: s.x, y: e.y };
  const okS = (corner.x - s.x) * ds.x + (corner.y - s.y) * ds.y > 0;
  const okE = (corner.x - e.x) * de.x + (corner.y - e.y) * de.y > 0;
  if (okS && okE) return [s, corner, e];
  return sh
    ? [s, { x: s1.x, y: s.y }, { x: s1.x, y: e1.y }, { x: e.x, y: e1.y }, e]
    : [s, { x: s.x, y: s1.y }, { x: e1.x, y: s1.y }, { x: e1.x, y: e.y }, e];
}

/** Drops duplicate and collinear points. */
export function simplify(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    out.push(p);
    while (out.length >= 3) {
      const [a, b, c] = out.slice(-3) as [Point, Point, Point];
      const collinear =
        (Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) ||
        (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01);
      if (!collinear) break;
      out.splice(out.length - 2, 1);
    }
  }
  return out;
}

export function boundsOf(pts: Point[]): Rect {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  if (minX === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Patch that brings a connector's points, bounds and remembered end positions up to date. */
export function connectorLayout(
  c: ConnectorElement,
  els: Record<ElementId, BoardElement>,
): Pick<ConnectorElement, "points" | "x" | "y" | "w" | "h" | "start" | "end"> {
  const points = routeConnector(c, els);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return {
    points,
    ...boundsOf(points),
    start: { ...c.start, x: first.x, y: first.y },
    end: { ...c.end, x: last.x, y: last.y },
  };
}

/** Samples a curved connector's cubic Bézier into a polyline (for hit tests and labels). */
export function flatten(c: Pick<ConnectorElement, "points" | "routing">): Point[] {
  if (c.routing !== "curved" || c.points.length !== 4) return c.points;
  const [p0, p1, p2, p3] = c.points as [Point, Point, Point, Point];
  const out: Point[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distToPolyline(p: Point, pts: Point[]): number {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, distToSegment(p, pts[i - 1]!, pts[i]!));
  return d;
}

/** Point at fraction `t` (0..1) along the polyline. */
export function pointAt(pts: Point[], t: number): Point {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0]!;
  let total = 0;
  for (let i = 1; i < pts.length; i++)
    total += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  const clamped = Math.max(0, Math.min(1, t));
  let left = total * clamped;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= seg && seg > 0)
      return { x: a.x + ((b.x - a.x) * left) / seg, y: a.y + ((b.y - a.y) * left) / seg };
    left -= seg;
  }
  return pts[pts.length - 1] ?? { x: 0, y: 0 };
}

/** Projects world point `p` onto polyline `pts`, returning the closest fraction `t` (0..1). */
export function projectOntoPolyline(pts: Point[], p: Point): number {
  if (pts.length < 2) return 0.5;
  let total = 0;
  const segLens: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    segLens.push(len);
    total += len;
  }
  if (total < 1e-6) return 0.5;
  let bestDist = Infinity;
  let bestAlong = total / 2;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const d = Math.hypot(p.x - (a.x + u * dx), p.y - (a.y + u * dy));
    if (d < bestDist) {
      bestDist = d;
      bestAlong = acc + u * segLens[i - 1]!;
    }
    acc += segLens[i - 1]!;
  }
  return Math.max(0, Math.min(1, bestAlong / total));
}

/** Point halfway along the polyline (where the label sits by default). */
export function midpoint(pts: Point[]): Point {
  return pointAt(pts, 0.5);
}
