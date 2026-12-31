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

export type TextValign = "top" | "middle" | "bottom";

export interface TextStyle {
  /** Font size in world pixels. */
  size: number;
  bold: boolean;
  italic?: boolean;
  align: TextAlign;
  valign?: TextValign;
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
  /** Web link opened from the element's link badge (Phase 9, Link tool K). */
  link?: string;
  /** Part of the board's custom thumbnail (right-click ▸ Set as board thumbnail). */
  thumb?: boolean;
  /**
   * Markdown note attached to this element (#49). Any element except connectors can hold one.
   * Stored as Markdown text so the file stays readable for people and AI agents.
   */
  note?: ElementNote;
}

export const SHAPE_KINDS = [
  "rect",
  "pill",
  "oval",
  "diamond",
  "parallelogram",
  "parallelogram-flipped",
  "trapezoid",
  "triangle",
  "hexagon",
  "cylinder",
  "bracket",
  "cloud",
  "star",
] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** Diagram shape (rectangle, diamond, oval…). Text is centred inside. */
export interface ShapeElement extends ElementBase {
  type: "shape";
  shape: ShapeKind;
  radius: number;
  text: string;
  font: TextStyle;
  /** Optional icon drawn inside the shape (selection bar ▸ Add icon). */
  icon?: string | null;
  /** Icon rendering variant for diagram shapes (Multicolor / Fill / Outline). */
  iconVariant?: IconVariant;
  /** Placed in Wireframe mode (greyscale layout box, no connection dots). */
  wireframe?: boolean;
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
export const CONNECTOR_ARROWHEADS = [
  "zero-or-one",
  "one",
  "zero-or-many",
  "one-or-many",
  "arrow",
  "circle",
  "diamond",
  "fork",
] as const;
export type ConnectorArrowheadKind = (typeof CONNECTOR_ARROWHEADS)[number];
export type Arrowhead = "none" | ConnectorArrowheadKind | "triangle";
export type ConnectorHopStyle = "arc" | "gap";
export type ConnectorLabelBg = "none" | "solid";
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
  /** Last non-"none" marker chosen for each end so toggling on/off restores it. */
  arrowStartLast?: ConnectorArrowheadKind;
  arrowEndLast?: ConnectorArrowheadKind;
  text: string;
  /** Optional text styling for the connector label. */
  font?: TextStyle;
  /** Label text colour (defaults to #293744). */
  labelColor?: string;
  /** Label background style: "none" (default, line breaks around text) or "solid" (white pill). */
  labelBg?: ConnectorLabelBg;
  /** Label position along the connector polyline, 0..1 (default 0.5 = midpoint). */
  labelPos?: number;
  /** Draw a small hop where this connector crosses another line. */
  jump?: boolean;
  /** Crossing hop style when jump is true: "gap" (clean break, Whimsical default) or "arc" (bridge). */
  hopStyle?: ConnectorHopStyle;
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
  /** Set by layout on a collapsed node: how many nodes are folded inside it (shown in its circle). */
  hiddenCount?: number;
  /** Which side of the root this branch grows on (defaults to "right"). */
  side?: "left" | "right";
  /** Incoming connector line style for this branch and its subtree (defaults to "solid"). */
  lineStyle?: "solid" | "dashed";
  /** Map layout direction stored on the root node (defaults to "horizontal"). */
  layout?: "horizontal" | "vertical";
  /** Connector shape stored on the root node (defaults to "curvy"). */
  connectorShape?: "curvy" | "angular";
}

export const WIRE_KINDS = [
  "button",
  "input",
  "checkbox",
  "radio",
  "switch",
  "avatar",
  "image",
  "line",
  "annotation",
  "link",
  "cross",
  "dropdown",
  "tabs",
  "tabs-mobile",
  "tabs-vertical",
  "textarea",
  "slider",
  "progress",
  "table",
  "lorem",
  "block",
  "circle",
  "overlay",
  "tooltip",
  "stars",
  "video",
  "map",
  "tag",
] as const;
export type WireKind = (typeof WIRE_KINDS)[number];

export type WireButtonVariant = "solid" | "outline" | "text";
export type WireSize = "xs" | "s" | "m" | "l" | "xl" | "xxl";
export type WireState =
  | "normal"
  | "disabled"
  | "focused"
  | "error"
  | "selected"
  | "indeterminate"
  | "disabled-selected"
  | "on"
  | "off"
  | "disabled-on";
export type WireAvatarShape = "circle" | "square";
export type WireShape = "rect" | "pill" | "circle";
export type WireFillStyle = "fill" | "outline" | "dash" | "transparent";
export type WireTableStyle =
  "plain-header" | "contrasting-header" | "alternating-rows" | "without-header" | "filled-without-header";
export type WireTabState = "normal" | "selected" | "disabled";
export type WireIconSide = "left" | "top" | "right";

export interface WireTabItem {
  label: string;
  icon?: string;
  iconSide?: WireIconSide;
  state?: WireTabState;
}

export interface WireTableCell {
  text: string;
  bold?: boolean;
  align?: TextAlign;
  color?: string;
  fillStyle?: "fill" | "outline";
  icon?: string;
}

/** Wireframe component (button, input, checkbox…). Drawn in greyscale, low fidelity on purpose. */
export interface WireElement extends ElementBase {
  type: "wire";
  kind: WireKind;
  text: string;
  font: TextStyle;
  /** Checkbox, radio and switch state. Button style lives only in `variant`. */
  checked: boolean;
  /** Slider and progress position, 0..1. */
  value: number;
  /** Disabled state for interactive wireframe components. */
  disabled?: boolean;
  /** Visual state for interactive wireframe components. */
  state?: WireState;
  /** Button / Link style variant: solid (Fill), outline, or text (Link). */
  variant?: WireButtonVariant;
  /** Component size preset (XS..XXL). */
  size?: WireSize;
  /** Optional Lucide icon name. */
  icon?: string;
  /** Icon placement ("left" | "right"). */
  iconSide?: "left" | "right";
  /** Optional separate label shown above the component when `showLabel` is true. */
  label?: string;
  /** Whether the separate label above the component is shown ("Add label" toggle). */
  showLabel?: boolean;
  /** Text input / Textarea placeholder styling (true = muted placeholder text, false = dark value text). */
  placeholder?: boolean;
  /** Active tab index (0-based) for tabs, tabs-mobile, and tabs-vertical. */
  activeTab?: number;
  /** Per-tab structured items (supersedes comma-separated `text` / `tabIcons`). */
  tabItems?: WireTabItem[];
  /** Legacy per-tab Lucide icon names for tabs-mobile. */
  tabIcons?: string[];
  /** Legacy whether tabs-mobile displays icons above labels. */
  showIcons?: boolean;
  /** Dropdown expanded menu preview. */
  open?: boolean;
  /** Structured dropdown option rows (first row = displayed value; following rows = menu items). */
  dropdownOptions?: string[];
  /** Legacy comma-separated menu items for an expanded dropdown. */
  options?: string;
  /** Legacy avatar shape ("circle" | "square"). */
  avatarShape?: WireAvatarShape;
  /** Shape for Avatar and Image ("rect" | "pill" | "circle"). */
  wireShape?: WireShape;
  /** Fill style for Avatar, Image, and Annotation. */
  fillStyle?: WireFillStyle;
  /** Table visual preset. */
  tableStyle?: WireTableStyle;
  /** Structured 2D table cells (rows × cols). */
  tableRows?: WireTableCell[][];
  /** Line endpoints relative to (x, y) for free-angle line dragging. */
  p1?: Point;
  p2?: Point;
  /** Annotation: show bold number badge beside text. */
  showNumber?: boolean;
  /** Annotation number value (1-based). */
  annotationNumber?: number;
  /** Annotation: show author footer (default true; "Hide author" sets false). */
  showAuthor?: boolean;
  /** Annotation author display name. */
  authorName?: string;
  /** Annotation right-hand arrow tip offset relative to (x, y). */
  arrowTarget?: Point;
  /** Legacy: whether progress bar displays its percentage value. */
  showValue?: boolean;
  /** Deterministic seed for Text, lorem and Text, block content generation. */
  seed?: number;
  /** Tooltip arrow edge ("top" | "right" | "bottom" | "left"). */
  arrowSide?: Side;
  /** Tooltip arrow position along its edge (0..1, default 0.22). */
  arrowOffset?: number;
  /** Stars rating (0..5, default 4). */
  rating?: number;
}

/** Wireframe frames. "phone" and "desktop" are older boards' names (drawn as iPhone / Window). */
export type DeviceKind =
  "plain" | "window" | "iphone" | "android" | "tablet" | "watch" | "iphone-duo" | "phone" | "desktop";

/** Wireframe device frame: title above it, drawn behind everything, carries what sits inside it. */
export interface FrameElement extends ElementBase {
  type: "frame";
  device: DeviceKind;
  text: string;
}

/** Freehand stroke. Points are [x, y, pressure] relative to x/y; resizing scales them. */
export interface StrokeElement extends ElementBase {
  type: "stroke";
  pen: "marker" | "highlighter";
  /** Stroke width in world px at creation. */
  size: number;
  pts: [number, number, number][];
}

export type IconVariant = "colour" | "filled" | "outline";

/** Lucide icon placed on the canvas (Phase 8). Its colour is style.stroke. */
export interface IconElement extends ElementBase {
  type: "icon";
  /** Lucide icon name, e.g. "cloud". */
  name: string;
  variant: IconVariant;
}

/** A Markdown note attached to an element. */
export interface ElementNote {
  /** Markdown source. Callouts use the \`> [!WARNING]\` syntax (warning, info, question, tip, alarm). */
  markdown: string;
  /** Pinned open on the canvas (phase 2). Kept in the file so later builds can use it. */
  pinned?: boolean;
}

/**
 * Standalone Markdown note: the same note with nothing attached (#49). Dragging it onto an
 * element attaches it. Carries every base field so older builds keep and save it unchanged.
 */
export interface NoteElement extends ElementBase {
  type: "note";
  /** Markdown source, title included (usually a leading \`# Title\` line). */
  markdown: string;
  /** How the card shows on the board. Anthony chose "title" (title-only card). */
  preview?: "badge" | "title" | "full";
}

export type BoardElement =
  | IconElement
  | StrokeElement
  | ShapeElement
  | TextElement
  | StickyElement
  | SectionElement
  | ConnectorElement
  | MindNodeElement
  | WireElement
  | FrameElement
  | NoteElement;

/** Sections and device frames: painted behind, moving them moves what sits inside. */
export type ContainerElement = SectionElement | FrameElement;
export function isContainer(el: BoardElement | undefined | null): el is ContainerElement {
  return !!el && (el.type === "section" || el.type === "frame");
}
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
