/**
 * Copy as ▸ PNG (⌘⇧C) and PNG with background: renders the selection (or the whole board) with
 * the canvas renderer at 2× and puts it on the system clipboard, as Whimsical's right-click does.
 */
import { fitRect } from "./camera";
import { unionRects } from "./geometry";
import { COLORS, renderScene } from "./renderer";
import type { Scene } from "./scene";
import type { BoardElement, ElementId } from "./types";
import { wireVisualRect } from "./wireframe";

const SCALE = 2;
const PAD = 16;
const MAX_SIDE = 8192;

/** The elements an image of \`ids\` shows: those ids, plus connectors running between two of them. */
export function imageElements(scene: Scene, ids: ReadonlySet<ElementId> | null): ElementId[] {
  if (!ids)
    return scene.data.order.filter(
      (id) =>
        !(
          scene.data.elements[id]!.type === "mindnode" &&
          (scene.data.elements[id] as { hidden: boolean }).hidden
        ),
    );
  return scene.data.order.filter((id) => {
    const e = scene.data.elements[id] as BoardElement;
    if (ids.has(id)) return true;
    return e.type === "connector" && !!e.start.id && !!e.end.id && ids.has(e.start.id) && ids.has(e.end.id);
  });
}

export async function renderPng(
  scene: Scene,
  ids: ReadonlySet<ElementId> | null,
  background: boolean,
): Promise<Blob> {
  const order = imageElements(scene, ids);
  const b = unionRects(order.map((id) => wireVisualRect(scene.data.elements[id]!)));
  if (!b) throw new Error("Nothing to copy");
  const scale = Math.min(SCALE, MAX_SIDE / (b.w + PAD * 2), MAX_SIDE / (b.h + PAD * 2));
  const w = Math.ceil((b.w + PAD * 2) * scale);
  const h = Math.ceil((b.h + PAD * 2) * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  const camera = fitRect(b, w / scale, h / scale, PAD, 4);
  renderScene(ctx, {
    elements: scene.data.elements,
    order,
    camera,
    width: w / scale,
    height: h / scale,
    dpr: scale,
    showGrid: false,
    background: background ? COLORS.canvas : null,
  });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the image"))),
      "image/png",
    ),
  );
}

/**
 * Puts the PNG on the clipboard. The blob is handed over as a promise so WebKit keeps the click's
 * user activation while it renders.
 */
export async function copyPng(
  scene: Scene,
  ids: ReadonlySet<ElementId> | null,
  background: boolean,
): Promise<void> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write)
    throw new Error("This system clipboard can't take images");
  await navigator.clipboard.write([new ClipboardItem({ "image/png": renderPng(scene, ids, background) })]);
}

export async function copyText(text: string): Promise<void> {
  if (!text.trim()) throw new Error("There is no text to copy");
  await navigator.clipboard.writeText(text);
}
