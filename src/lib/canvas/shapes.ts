import type { Rect, ShapeKind } from "./types";

/**
 * Builds the outline of a diagram shape inside rect `r` on `path` (a CanvasRenderingContext2D or Path2D).
 * Everything is drawn from the element's bounding box so resize just works.
 */
export type PathTarget = Pick<
  CanvasRenderingContext2D,
  "moveTo" | "lineTo" | "bezierCurveTo" | "quadraticCurveTo" | "closePath" | "ellipse" | "roundRect" | "rect"
>;

export function shapePath(p: PathTarget, kind: ShapeKind, r: Rect, radius = 2): void {
  const { x, y, w, h } = r;
  const cx = x + w / 2;
  const cy = y + h / 2;
  switch (kind) {
    case "rect": {
      const rr = Math.min(radius, w / 2, h / 2);
      if (rr > 0) p.roundRect(x, y, w, h, rr);
      else p.rect(x, y, w, h);
      return;
    }
    case "pill":
      p.roundRect(x, y, w, h, Math.min(w, h) / 2);
      return;
    case "oval":
      p.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      return;
    case "diamond":
      poly(p, [
        [cx, y],
        [x + w, cy],
        [cx, y + h],
        [x, cy],
      ]);
      return;
    case "parallelogram": {
      const inset = Math.min(w * 0.2, h * 0.6);
      poly(p, [
        [x + inset, y],
        [x + w, y],
        [x + w - inset, y + h],
        [x, y + h],
      ]);
      return;
    }
    case "parallelogram-flipped": {
      const inset = Math.min(w * 0.2, h * 0.6);
      poly(p, [
        [x, y],
        [x + w - inset, y],
        [x + w, y + h],
        [x + inset, y + h],
      ]);
      return;
    }
    case "trapezoid": {
      const inset = Math.min(w * 0.18, h * 0.6);
      poly(p, [
        [x + inset, y],
        [x + w - inset, y],
        [x + w, y + h],
        [x, y + h],
      ]);
      return;
    }
    case "triangle":
      poly(p, [
        [cx, y],
        [x + w, y + h],
        [x, y + h],
      ]);
      return;
    case "hexagon": {
      const inset = Math.min(w * 0.2, h * 0.5);
      poly(p, [
        [x + inset, y],
        [x + w - inset, y],
        [x + w, cy],
        [x + w - inset, y + h],
        [x + inset, y + h],
        [x, cy],
      ]);
      return;
    }
    case "cylinder": {
      const ry = Math.min(h * 0.14, 14);
      p.moveTo(x, y + ry);
      p.bezierCurveTo(x, y - ry / 3, x + w, y - ry / 3, x + w, y + ry);
      p.lineTo(x + w, y + h - ry);
      p.bezierCurveTo(x + w, y + h + ry / 3, x, y + h + ry / 3, x, y + h - ry);
      p.closePath();
      return;
    }
    case "bracket": {
      // open "[ ]" pair: drawn as stroke only by the renderer
      const arm = Math.min(14, w * 0.15);
      p.moveTo(x + arm, y);
      p.lineTo(x, y);
      p.lineTo(x, y + h);
      p.lineTo(x + arm, y + h);
      p.moveTo(x + w - arm, y);
      p.lineTo(x + w, y);
      p.lineTo(x + w, y + h);
      p.lineTo(x + w - arm, y + h);
      return;
    }
    case "star": {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const k = i % 2 === 0 ? 1 : 0.45;
        pts.push([cx + Math.cos(a) * (w / 2) * k, cy + Math.sin(a) * (h / 2) * k + h * 0.04]);
      }
      poly(p, pts);
      return;
    }
    case "cloud": {
      const u = (fx: number, fy: number): [number, number] => [x + w * fx, y + h * fy];
      const m = u(0.22, 0.86);
      p.moveTo(m[0], m[1]);
      curve(p, u(0.02, 0.86), u(0.0, 0.5), u(0.18, 0.46));
      curve(p, u(0.12, 0.12), u(0.42, 0.04), u(0.5, 0.22));
      curve(p, u(0.6, 0.0), u(0.86, 0.1), u(0.82, 0.36));
      curve(p, u(1.02, 0.4), u(1.02, 0.86), u(0.8, 0.86));
      p.closePath();
      return;
    }
  }
}

function poly(p: PathTarget, pts: [number, number][]) {
  p.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i]![0], pts[i]![1]);
  p.closePath();
}

function curve(p: PathTarget, c1: [number, number], c2: [number, number], to: [number, number]) {
  p.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], to[0], to[1]);
}

/** Area inside a shape where text fits (diamonds and triangles have less room). */
export function textBox(kind: ShapeKind, r: Rect): Rect {
  const pad = 10;
  switch (kind) {
    case "diamond":
      return { x: r.x + r.w * 0.22, y: r.y + r.h * 0.22, w: r.w * 0.56, h: r.h * 0.56 };
    case "triangle":
      return { x: r.x + r.w * 0.25, y: r.y + r.h * 0.45, w: r.w * 0.5, h: r.h * 0.5 };
    case "star":
      return { x: r.x + r.w * 0.3, y: r.y + r.h * 0.35, w: r.w * 0.4, h: r.h * 0.4 };
    case "hexagon":
    case "trapezoid":
    case "parallelogram":
    case "parallelogram-flipped":
      return { x: r.x + r.w * 0.18, y: r.y + pad, w: r.w * 0.64, h: r.h - pad * 2 };
    case "oval":
      return { x: r.x + r.w * 0.15, y: r.y + r.h * 0.15, w: r.w * 0.7, h: r.h * 0.7 };
    case "cylinder":
      return { x: r.x + pad, y: r.y + Math.min(r.h * 0.2, 20), w: r.w - pad * 2, h: r.h * 0.7 };
    case "cloud":
      return { x: r.x + r.w * 0.18, y: r.y + r.h * 0.28, w: r.w * 0.64, h: r.h * 0.5 };
    default:
      return { x: r.x + pad, y: r.y + pad / 2, w: Math.max(4, r.w - pad * 2), h: Math.max(4, r.h - pad) };
  }
}

/** Shapes drawn as an outline only (no fill). */
export function isOpenShape(kind: ShapeKind): boolean {
  return kind === "bracket";
}
