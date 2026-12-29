/**
 * Wireframe rectangles act as containers, like Whimsical's "auto grouping":
 * whatever sits fully inside a rectangle is carried when the rectangle moves,
 * and is painted above it so it stays clickable.
 *
 * Containment is not stored. It is computed from the current geometry when a
 * move starts (the same model sections and device frames already use), so
 * dropping an element inside a rectangle links it and dragging it out releases
 * it, with nothing to keep in sync.
 */
import type { Transaction } from "./scene";
import type { Scene } from "./scene";
import type { BoardElement, ShapeElement } from "./types";
import { rectContainsRect } from "./geometry";

export function isWireRectangle(el: BoardElement | undefined | null): el is ShapeElement {
  return !!el && el.type === "shape" && el.shape === "rect";
}

/** Elements fully inside a wireframe rectangle (locked ones and connectors excluded, as for sections). */
export function wireContents(scene: Scene, rect: BoardElement): BoardElement[] {
  if (!isWireRectangle(rect)) return [];
  return scene
    .ordered()
    .filter(
      (e) =>
        e.id !== rect.id &&
        !e.locked &&
        e.type !== "connector" &&
        e.type !== "section" &&
        e.type !== "frame" &&
        rectContainsRect(rect, e),
    );
}

/**
 * Paint order: an element fully inside a wireframe rectangle that is painted
 * behind it is brought just above it (relative order kept). Rectangles of the
 * same bounds never swap. Returns true when the order changed.
 */
export function liftWireContents(scene: Scene, tx: Transaction): boolean {
  let any = false;
  for (let pass = 0; pass < 50; pass++) {
    let changed = false;
    for (const rid of [...scene.data.order]) {
      const rect = scene.get(rid);
      if (!isWireRectangle(rect)) continue;
      const order = scene.data.order;
      const idx = order.indexOf(rid);
      const behind: string[] = [];
      for (let k = 0; k < idx; k++) {
        const el = scene.get(order[k]!)!;
        if (el.type === "section" || el.type === "frame") continue;
        if (isWireRectangle(el) && rectContainsRect(el, rect)) continue;
        if (rectContainsRect(rect, el)) behind.push(el.id);
      }
      if (!behind.length) continue;
      const set = new Set(behind);
      const next = order.filter((id) => !set.has(id));
      next.splice(next.indexOf(rid) + 1, 0, ...behind);
      tx.setOrder(next);
      changed = true;
      any = true;
    }
    if (!changed) break;
  }
  return any;
}
