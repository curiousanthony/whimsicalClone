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

export type TextAlign = "left" | "center" | "right";

export interface TextStyle {
  /** Font size in world pixels. */
  size: number;
  bold: boolean;
  align: TextAlign;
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

export const SHAPE_KINDS = [
  "rect",
  "pill",
  "oval",
  "diamond",
  "trapezoid",
  "triangle",
  "hexagon",
  "cylinder",
  "bracket",
  "star",
  "cloud",
] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** Diagram shape (rectangle, diamond, oval…). Text is centred inside. */
export interface ShapeElement extends ElementBase {
  type: "shape";
  shape: ShapeKind;
  radius: number;
  text: string;
  font: TextStyle;
}

/** Free text block: wraps at its width, height follows the text. */
export interface TextElement extends ElementBase {
  type: "text";
  text: string;
  font: TextStyle;
}

export interface StickyElement extends ElementBase {
  type: "sticky";
  text: string;
  font: TextStyle;
}

/** Titled area drawn behind everything; moving it moves what sits inside. */
export interface SectionElement extends ElementBase {
  type: "section";
  text: string;
}

export type Side = "top" | "right" | "bottom" | "left";
export type Arrowhead = "none" | "arrow" | "triangle" | "circle";
export type Routing = "elbow" | "straight" | "curved";

export interface ConnectorEnd {
  /** Attached element, or null for a free end. */
  id: ElementId | null;
  /** Side of the attached element; null picks the side facing the other end. */
  side: Side | null;
  /** Position of a free end (world); last known point for attached ends. */
  x: number;
  y: number;
}

/** Line between two points or elements. x/y/w/h are derived bounds of `points`. */
export interface ConnectorElement extends ElementBase {
  type: "connector";
  start: ConnectorEnd;
  end: ConnectorEnd;
  routing: Routing;
  arrowStart: Arrowhead;
  arrowEnd: Arrowhead;
  text: string;
  /** Routed polyline (curved: [p0, c1, c2, p3]). Recomputed whenever an end or attached element moves. */
  points: Point[];
}

/**
 * Mind map node. Nodes of one map share `rootId`; the root has `parentId: null`.
 * Position, size, colour, `hidden` and `anchor` are written by the automatic layout.
 */
export interface MindNodeElement extends ElementBase {
  type: "mindnode";
  rootId: ElementId;
  parentId: ElementId | null;
  /** Order among siblings (fractional, so inserting between two never renumbers). */
  index: number;
  collapsed: boolean;
  /** Inside a collapsed branch: not drawn, not hit. */
  hidden: boolean;
  text: string;
  font: TextStyle;
  /** Branch colour (each main branch has its own). */
  colour: string;
  /** Where the branch line from the parent starts (null for the root). */
  anchor: Point | null;
  /** Optional icon id (Phase 8 icon picker). */
  icon: string | null;
}

export type BoardElement =
  ShapeElement | TextElement | StickyElement | SectionElement | ConnectorElement | MindNodeElement;
export type ElementType = BoardElement["type"];
/** Kept for older call sites: a rectangle is a shape. */
export type RectElement = ShapeElement;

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

export function hasText(el: BoardElement): el is Extract<BoardElement, { text: string }> {
  return typeof (el as { text?: unknown }).text === "string";
}
