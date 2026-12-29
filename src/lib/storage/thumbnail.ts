import { fitRect } from "../canvas/camera";
import { unionRects } from "../canvas/geometry";
import { wireVisualRect } from "../canvas/wireframe";
import { renderScene } from "../canvas/renderer";
import type { Scene } from "../canvas/scene";

export const THUMB_W = 480;
export const THUMB_H = 300;

/** Renders a board preview at 2× card size with the same renderer as the canvas (no grid, no selection). */
export async function renderThumbnail(scene: Scene): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  // a custom thumbnail (right-click ▸ Set as board thumbnail) frames just the marked elements
  const marked = scene
    .ordered()
    .filter((e) => e.thumb)
    .map((e) => e.id);
  const ids = marked.length ? marked : scene.data.order;
  const b = unionRects(ids.map((id) => wireVisualRect(scene.data.elements[id]!)));
  const camera = b ? fitRect(b, THUMB_W, THUMB_H, 24, 1) : { ox: 0, oy: 0, zoom: 1 };
  renderScene(ctx, {
    elements: scene.data.elements,
    // Whimsical draws only the chosen objects in a custom thumbnail
    order: marked.length ? scene.data.order.filter((id) => marked.includes(id)) : scene.data.order,
    camera,
    width: THUMB_W,
    height: THUMB_H,
    dpr: 1,
    showGrid: false,
    background: "#f6f8fa",
  });
  return canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
}
