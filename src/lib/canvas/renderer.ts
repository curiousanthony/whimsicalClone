import { visibleWorldRect, worldRectToScreen, type Camera } from "./camera";
import { rectsIntersect } from "./geometry";
import { HANDLES, handlePoint } from "./editor";
import type { BoardElement, ElementId, Rect } from "./types";

/**
 * Canvas2D renderer. One <canvas>, redrawn only when something changed (see CanvasView).
 * Elements outside the viewport are culled; tiny elements skip strokes (level of detail),
 * which keeps 2,000+ elements well inside a 16 ms frame.
 */
export const COLORS = {
  canvas: "#f0f4f7",
  dot: "#c3cdd7",
  accent: "#7b4fe0",
  accentFill: "rgba(123, 79, 224, 0.08)",
  handleStroke: "#7b4fe0",
};

export const GRID_DOT_SPACING = 24;

export interface RenderState {
  elements: Record<ElementId, BoardElement>;
  order: ElementId[];
  camera: Camera;
  width: number;
  height: number;
  dpr: number;
  selection?: ReadonlySet<ElementId>;
  hoverId?: ElementId | null;
  marquee?: Rect | null;
  showHandles?: boolean;
  showGrid?: boolean;
  background?: string | null;
}

export interface RenderStats {
  drawn: number;
  culled: number;
}

export function renderScene(ctx: CanvasRenderingContext2D, s: RenderState): RenderStats {
  const { camera: c, dpr, width, height } = s;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (s.background === null) ctx.clearRect(0, 0, width, height);
  else {
    ctx.fillStyle = s.background ?? COLORS.canvas;
    ctx.fillRect(0, 0, width, height);
  }
  if (s.showGrid !== false) drawGrid(ctx, c, width, height);

  // world space
  ctx.setTransform(dpr * c.zoom, 0, 0, dpr * c.zoom, dpr * c.ox, dpr * c.oy);
  const view = visibleWorldRect(c, width, height);
  let drawn = 0;
  let culled = 0;
  for (const id of s.order) {
    const el = s.elements[id];
    if (!el) continue;
    if (!rectsIntersect(view, el)) {
      culled++;
      continue;
    }
    drawElement(ctx, el, c.zoom);
    drawn++;
  }

  // screen-space overlays
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (s.hoverId && !s.selection?.has(s.hoverId)) {
    const el = s.elements[s.hoverId];
    if (el) strokeScreenRect(ctx, worldRectToScreen(c, el), COLORS.accent, 1.5);
  }
  if (s.selection && s.selection.size > 0) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const id of s.selection) {
      const el = s.elements[id];
      if (!el) continue;
      const r = worldRectToScreen(c, el);
      if (s.selection.size > 1) strokeScreenRect(ctx, r, COLORS.accent, 1);
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    if (minX !== Infinity) {
      const b = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      strokeScreenRect(ctx, b, COLORS.accent, 1.5);
      if (s.showHandles !== false) drawHandles(ctx, b);
    }
  }
  if (s.marquee) {
    const r = worldRectToScreen(c, s.marquee);
    ctx.fillStyle = COLORS.accentFill;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    strokeScreenRect(ctx, r, COLORS.accent, 1);
  }
  return { drawn, culled };
}

function drawGrid(ctx: CanvasRenderingContext2D, c: Camera, width: number, height: number) {
  const spacing = GRID_DOT_SPACING * c.zoom;
  if (spacing < 9) return; // too dense when zoomed far out: hide, like Whimsical
  const alpha = Math.min(1, (spacing - 9) / 9);
  const startX = (((c.ox % spacing) + spacing) % spacing) - spacing;
  const startY = (((c.oy % spacing) + spacing) % spacing) - spacing;
  const size = 1.6;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COLORS.dot;
  ctx.beginPath();
  for (let x = startX; x < width + spacing; x += spacing) {
    for (let y = startY; y < height + spacing; y += spacing)
      ctx.rect(Math.round(x) - size / 2, Math.round(y) - size / 2, size, size);
  }
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawElement(ctx: CanvasRenderingContext2D, el: BoardElement, zoom: number) {
  const st = el.style;
  ctx.globalAlpha = st.opacity;
  const tiny = Math.min(el.w, el.h) * zoom < 3;
  if (tiny) {
    ctx.fillStyle = st.strokeStyle === "none" ? st.fill : st.stroke;
    ctx.fillRect(el.x, el.y, el.w, el.h);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.beginPath();
  const r = Math.min(el.radius, el.w / 2, el.h / 2);
  if (r > 0 && zoom * r > 0.5) ctx.roundRect(el.x, el.y, el.w, el.h, r);
  else ctx.rect(el.x, el.y, el.w, el.h);
  ctx.fillStyle = st.fill;
  ctx.fill();
  if (st.strokeStyle !== "none") {
    ctx.lineWidth = st.strokeWidth;
    ctx.strokeStyle = st.stroke;
    if (st.strokeStyle === "dashed") ctx.setLineDash([6, 4]);
    ctx.stroke();
    if (st.strokeStyle === "dashed") ctx.setLineDash([]);
  }
  if (el.text && el.w * zoom > 24) {
    ctx.fillStyle = st.strokeStyle === "none" && isDark(st.fill) ? "#ffffff" : "#293845";
    ctx.font = '500 14px "Dinsical", -apple-system, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(el.text, el.x + el.w / 2, el.y + el.h / 2, el.w - 12);
  }
  ctx.globalAlpha = 1;
}

function isDark(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l < 140;
}

function strokeScreenRect(ctx: CanvasRenderingContext2D, r: Rect, color: string, width: number) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.strokeRect(Math.round(r.x) + 0.5, Math.round(r.y) + 0.5, Math.round(r.w), Math.round(r.h));
}

function drawHandles(ctx: CanvasRenderingContext2D, b: Rect) {
  const s = 8;
  ctx.lineWidth = 1;
  for (const h of HANDLES) {
    if (b.w < 24 && (h === "n" || h === "s")) continue;
    if (b.h < 24 && (h === "e" || h === "w")) continue;
    const p = handlePoint(b, h);
    const x = Math.round(p.x - s / 2) + 0.5;
    const y = Math.round(p.y - s / 2) + 0.5;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = COLORS.handleStroke;
    ctx.strokeRect(x, y, s, s);
  }
}
