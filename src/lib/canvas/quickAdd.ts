import { END_GAP, routeConnector } from "./connectors";
import { isConnectable, makeConnector } from "./elements";
import {
  isContainer,
  type BoardElement,
  type ConnectorElement,
  type ElementId,
  type Point,
  type Rect,
  type Side,
} from "./types";

/** Farthest edge-to-edge gap (board pixels) at which quick add connects to an existing element. */
export const QUICK_ADD_CONNECT_DISTANCE = 480;

export const OPPOSITE_SIDE: Record<Side, Side> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

/** Coordinates in the frame of a handle: forward grows outward from the source, across spans its edge. */
export function directionalRect(src: Rect, r: Rect, side: Side): Rect {
  switch (side) {
    case "right":
      return { x: r.x - (src.x + src.w), y: r.y - src.y, w: r.w, h: r.h };
    case "left":
      return { x: src.x - (r.x + r.w), y: r.y - src.y, w: r.w, h: r.h };
    case "bottom":
      return { x: r.y - (src.y + src.h), y: r.x - src.x, w: r.h, h: r.w };
    case "top":
      return { x: src.y - (r.y + r.h), y: r.x - src.x, w: r.h, h: r.w };
  }
}

/**
 * The existing element a quick-add handle connects to, if any.
 * - The element must lie entirely on that side, at most 480 board pixels away.
 * - It must overlap the band extending from the source's edge (the source's width or height).
 * - Sections, frames, freehand drawings, connectors and mind map nodes are not automatic targets.
 * - Elements already reached by a connector from this source are skipped; connections between the
 *   target and other elements do not matter.
 * - A shape already connected from this source blocks a farther shape behind it, so the connector
 *   never runs through it; with nothing else available, quick add creates a branch as before.
 * - A target closer than the two 3 px end gaps (6 px) is skipped: the arrow would be reversed,
 *   zero-length or loop back on itself.
 * - The nearest element wins. Ties prefer the one crossing the handle's centre line, then the one
 *   whose centre is closest to it, then the topmost one.
 */
export function findQuickAddTarget(
  src: BoardElement,
  side: Side,
  elements: readonly BoardElement[],
): BoardElement | null {
  if (!isConnectable(src) || src.type === "sticky" || src.type === "mindnode") return null;
  const connected = new Set<string>();
  for (const e of elements)
    if (e.type === "connector" && e.start.id === src.id && e.end.id) connected.add(e.end.id);

  const span = side === "top" || side === "bottom" ? src.w : src.h;
  const candidates: { el: BoardElement; r: Rect; order: number; centred: boolean; offset: number }[] = [];
  elements.forEach((el, order) => {
    if (el.id === src.id || !isConnectable(el) || isContainer(el) || el.type === "mindnode") return;
    const r = directionalRect(src, el, side);
    if (r.x <= 2 * END_GAP || r.x > QUICK_ADD_CONNECT_DISTANCE) return;
    if (Math.min(span, r.y + r.h) - Math.max(0, r.y) <= 0) return;
    candidates.push({
      el,
      r,
      order,
      centred: r.y <= span / 2 && r.y + r.h >= span / 2,
      offset: Math.abs(r.y + r.h / 2 - span / 2),
    });
  });
  candidates.sort(
    (a, b) =>
      a.r.x - b.r.x || Number(b.centred) - Number(a.centred) || a.offset - b.offset || b.order - a.order,
  );
  const blockers = candidates.filter((c) => connected.has(c.el.id));
  const byId: Record<ElementId, BoardElement> = {};
  for (const el of elements) byId[el.id] = el;
  for (const c of candidates) {
    if (connected.has(c.el.id)) continue;
    const blocked = blockers.some((b) => {
      if (b.r.x >= c.r.x) return false;
      const lo = Math.max(0, b.r.y, c.r.y);
      const hi = Math.min(span, b.r.y + b.r.h, c.r.y + c.r.h);
      return hi - lo > 0;
    });
    if (blocked) continue;
    // The routed arrow can also cross a connected shape whose band does not overlap the target's.
    const route = routeConnector(quickAddConnector(src, c.el, side), byId);
    if (blockers.some((b) => b.el.id !== c.el.id && routeCrosses(route, b.el))) continue;
    return c.el;
  }
  return null;
}

/** Whether an orthogonal route passes through the interior of `r` (running along its edge does not count). */
function routeCrosses(points: readonly Point[], r: Rect): boolean {
  const eps = 0.5;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (a.x === b.x) {
      if (a.x <= r.x + eps || a.x >= r.x + r.w - eps) continue;
      if (Math.min(Math.max(a.y, b.y), r.y + r.h - eps) - Math.max(Math.min(a.y, b.y), r.y + eps) > 0)
        return true;
    } else if (a.y === b.y) {
      if (a.y <= r.y + eps || a.y >= r.y + r.h - eps) continue;
      if (Math.min(Math.max(a.x, b.x), r.x + r.w - eps) - Math.max(Math.min(a.x, b.x), r.x + eps) > 0)
        return true;
    }
  }
  return false;
}

/** Normal elbow connector from the chosen handle to the facing side of an existing element. */
export function quickAddConnector(src: BoardElement, target: BoardElement, side: Side): ConnectorElement {
  return makeConnector(
    { id: src.id, side, x: src.x, y: src.y },
    { id: target.id, side: OPPOSITE_SIDE[side], x: target.x, y: target.y },
  );
}
