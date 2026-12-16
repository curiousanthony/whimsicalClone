import { describe, expect, it } from "vitest";
import { recogniseShape, type StrokePoint } from "../src/lib/canvas/strokes";

const pt = (x: number, y: number): StrokePoint => ({ x, y, p: 0.6 });

describe("shape recognition", () => {
  it("recognises a rough rectangle", () => {
    const r: StrokePoint[] = [];
    for (let x = 300; x <= 460; x += 8) r.push(pt(x, 250 + Math.sin(x) * 2));
    for (let y = 250; y <= 350; y += 8) r.push(pt(460 + Math.sin(y) * 2, y));
    for (let x = 460; x >= 300; x -= 8) r.push(pt(x, 350));
    for (let y = 350; y >= 252; y -= 8) r.push(pt(300, y));
    expect(recogniseShape(r)?.kind).toBe("rect");
  });
  it("recognises a rough oval", () => {
    const o: StrokePoint[] = [];
    for (let t = 0; t <= 6.4; t += 0.15) o.push(pt(650 + 80 * Math.cos(t), 300 + 50 * Math.sin(t)));
    expect(recogniseShape(o)?.kind).toBe("oval");
  });
  it("recognises a rough diamond", () => {
    const d: StrokePoint[] = [];
    const corners = [
      [800, 250],
      [880, 300],
      [800, 350],
      [720, 300],
      [800, 250],
    ];
    for (let i = 1; i < corners.length; i++)
      for (let t = 0; t < 1; t += 0.1) {
        const [ax, ay] = corners[i - 1]!;
        const [bx, by] = corners[i]!;
        d.push(pt(ax! + (bx! - ax!) * t, ay! + (by! - ay!) * t));
      }
    expect(recogniseShape(d)?.kind).toBe("diamond");
  });
  it("leaves open strokes and handwriting alone", () => {
    const line: StrokePoint[] = [];
    for (let x = 300; x <= 520; x += 10) line.push(pt(x, 500));
    expect(recogniseShape(line)).toBeNull();
    const wave: StrokePoint[] = [];
    for (let x = 0; x <= 300; x += 5) wave.push(pt(x, 50 * Math.sin(x / 20)));
    expect(recogniseShape(wave)).toBeNull();
  });
});
