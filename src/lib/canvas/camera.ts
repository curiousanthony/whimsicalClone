import { clamp } from "./geometry";
import type { Point, Rect } from "./types";

/** screen = world * zoom + offset (screen units are CSS pixels). */
export interface Camera {
  ox: number;
  oy: number;
  zoom: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
/** Discrete levels used by = / - and the zoom buttons. */
export const ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export function defaultCamera(): Camera {
  return { ox: 0, oy: 0, zoom: 1 };
}

export function screenToWorld(c: Camera, p: Point): Point {
  return { x: (p.x - c.ox) / c.zoom, y: (p.y - c.oy) / c.zoom };
}

export function worldToScreen(c: Camera, p: Point): Point {
  return { x: p.x * c.zoom + c.ox, y: p.y * c.zoom + c.oy };
}

export function worldRectToScreen(c: Camera, r: Rect): Rect {
  return { x: r.x * c.zoom + c.ox, y: r.y * c.zoom + c.oy, w: r.w * c.zoom, h: r.h * c.zoom };
}

/** Visible world rectangle for a viewport of the given CSS size. */
export function visibleWorldRect(c: Camera, width: number, height: number): Rect {
  return { x: -c.ox / c.zoom, y: -c.oy / c.zoom, w: width / c.zoom, h: height / c.zoom };
}

/** Zoom to `zoom`, keeping the world point under screen point `anchor` fixed. */
export function zoomAt(c: Camera, zoom: number, anchor: Point): Camera {
  const z = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const w = screenToWorld(c, anchor);
  return { zoom: z, ox: anchor.x - w.x * z, oy: anchor.y - w.y * z };
}

export function nextZoomStep(zoom: number, dir: 1 | -1): number {
  if (dir > 0) return ZOOM_STEPS.find((s) => s > zoom + 1e-6) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((s) => s < zoom - 1e-6) ?? MIN_ZOOM;
}

export function panBy(c: Camera, dx: number, dy: number): Camera {
  return { ...c, ox: c.ox + dx, oy: c.oy + dy };
}

/** Camera that fits `bounds` in the viewport with padding, never zooming in past `maxZoom`. */
export function fitRect(bounds: Rect, width: number, height: number, padding = 80, maxZoom = 1): Camera {
  const availW = Math.max(1, width - padding * 2);
  const availH = Math.max(1, height - padding * 2);
  const zoom = clamp(
    Math.min(availW / Math.max(1, bounds.w), availH / Math.max(1, bounds.h), maxZoom),
    MIN_ZOOM,
    MAX_ZOOM,
  );
  return {
    zoom,
    ox: width / 2 - (bounds.x + bounds.w / 2) * zoom,
    oy: height / 2 - (bounds.y + bounds.h / 2) * zoom,
  };
}
