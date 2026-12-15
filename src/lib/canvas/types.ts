/**
 * Scene model shared by every board mode. Plain JSON-serialisable data:
 * elements are never mutated in place; every change replaces the element object,
 * which keeps undo snapshots cheap (they are just references).
 */
export type ElementId = string;
export type GroupId = string;
export type StrokeStyle = "solid" | "dashed" | "none";
export type Rotation = 0 | 90 | 180 | 270;

export interface ElementStyle {
  fill: string;
  stroke: string;
  strokeStyle: StrokeStyle;
  strokeWidth: number;
  /** 0..1 */
  opacity: number;
}

export interface ElementBase {
  id: ElementId;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: Rotation;
  /** Group membership, innermost group first, outermost last. */
  groupIds: GroupId[];
  locked: boolean;
  style: ElementStyle;
}

/** Placeholder rectangle (Phase 2). Later phases add shapes, connectors, notes, mind-map nodes, strokes… */
export interface RectElement extends ElementBase {
  type: "rect";
  radius: number;
  text: string;
}

export type BoardElement = RectElement;
export type ElementType = BoardElement["type"];

export interface SceneData {
  elements: Record<ElementId, BoardElement>;
  /** Paint order, back to front. */
  order: ElementId[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export function emptyScene(): SceneData {
  return { elements: {}, order: [] };
}
