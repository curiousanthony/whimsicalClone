import { newId } from "./ids";
import { normalizeNoteFields } from "./notes";
import { defaultStyle } from "./style";
import type {
  Side,
  BoardElement,
  ConnectorElement,
  ConnectorEnd,
  ElementBase,
  IconElement,
  IconVariant,
  Rect,
  SceneData,
  SectionElement,
  ShapeElement,
  ShapeKind,
  StickyElement,
  TextElement,
  TextStyle,
} from "./types";
const ALL_SIDES: readonly Side[] = ["top", "right", "bottom", "left"];

/** Whimsical default diagram border (light blue-gray). */
export const DIAGRAM_BORDER = "#c4cfda";
/** Whimsical connector slate gray. */
export const CONNECTOR_COLOUR = "#798897";

/** Default sizes, multiples of the 12 px snap grid so new shapes line up. */
export const SHAPE_SIZES: Record<ShapeKind, { w: number; h: number }> = {
  rect: { w: 192, h: 96 },
  pill: { w: 192, h: 96 },
  oval: { w: 144, h: 144 },
  diamond: { w: 192, h: 144 },
  parallelogram: { w: 168, h: 96 },
  "parallelogram-flipped": { w: 168, h: 96 },
  trapezoid: { w: 168, h: 96 },
  triangle: { w: 132, h: 120 },
  hexagon: { w: 168, h: 96 },
  cylinder: { w: 132, h: 120 },
  bracket: { w: 168, h: 96 },
  star: { w: 120, h: 120 },
  cloud: { w: 192, h: 120 },
};
export const STICKY_SIZE = { w: 192, h: 192 };
export const TEXT_DEFAULT_W = 240;
export const SECTION_DEFAULT = { w: 600, h: 384 };

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  rect: "Rectangle",
  pill: "Pill",
  oval: "Oval",
  diamond: "Diamond",
  parallelogram: "Parallelogram",
  "parallelogram-flipped": "Flipped parallelogram",
  trapezoid: "Trapezoid",
  triangle: "Triangle",
  hexagon: "Hexagon",
  cylinder: "Cylinder",
  bracket: "Bracket",
  star: "Star",
  cloud: "Cloud",
};

export const STICKY_COLOURS = [
  { name: "Yellow", fill: "#fff1a8" },
  { name: "Orange", fill: "#ffd9b0" },
  { name: "Pink", fill: "#ffd4e6" },
  { name: "Violet", fill: "#e3d9ff" },
  { name: "Blue", fill: "#cfe6ff" },
  { name: "Green", fill: "#d2f1d0" },
  { name: "Grey", fill: "#e6ebef" },
];

export function defaultFont(size = 18): TextStyle {
  return { size, bold: false, align: "center" };
}

function base(r: Rect): Omit<ElementBase, "type"> {
  return {
    id: newId("e"),
    x: r.x,
    y: r.y,
    w: r.w,
    h: r.h,
    rotation: 0,
    groupIds: [],
    locked: false,
    style: { ...defaultStyle(), stroke: "#8a99a8" },
  };
}

export function makeShape(kind: ShapeKind, r: Rect, extra: Partial<ShapeElement> = {}): ShapeElement {
  return {
    ...base(r),
    type: "shape",
    shape: kind,
    radius: 2,
    text: "",
    font: defaultFont(),
    // Whimsical default "Outline": white fill, 2px light blue-gray border, no shadow
    style: { ...defaultStyle(), fill: "#ffffff", stroke: DIAGRAM_BORDER, strokeWidth: 2 },
    ...extra,
  };
}

export function makeText(r: Rect, extra: Partial<TextElement> = {}): TextElement {
  return {
    ...base(r),
    type: "text",
    text: "",
    font: { size: 16, bold: false, align: "left" },
    style: { ...defaultStyle(), fill: "transparent", strokeStyle: "none" },
    ...extra,
  };
}

export function makeSticky(r: Rect, extra: Partial<StickyElement> = {}): StickyElement {
  return {
    ...base(r),
    type: "sticky",
    text: "",
    font: { size: 16, bold: false, align: "left" },
    style: { ...defaultStyle(), fill: STICKY_COLOURS[0]!.fill, strokeStyle: "none" },
    ...extra,
  };
}

export function makeSection(r: Rect, extra: Partial<SectionElement> = {}): SectionElement {
  return {
    ...base(r),
    type: "section",
    text: "Section",
    style: { ...defaultStyle(), fill: "#f7f9fb", stroke: "#c9d3dc", strokeWidth: 1 },
    ...extra,
  };
}

export function freeEnd(x: number, y: number): ConnectorEnd {
  return { id: null, side: null, x, y };
}

export function makeConnector(
  start: ConnectorEnd,
  end: ConnectorEnd,
  extra: Partial<ConnectorElement> = {},
): ConnectorElement {
  return {
    ...base({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: 0, h: 0 }),
    type: "connector",
    start,
    end,
    routing: "elbow",
    arrowStart: "none",
    arrowEnd: "arrow",
    text: "",
    jump: true,
    hopStyle: "gap",
    points: [
      { x: start.x, y: start.y },
      { x: end.x, y: end.y },
    ],
    style: { ...defaultStyle(), fill: "transparent", stroke: CONNECTOR_COLOUR, strokeWidth: 4 },
    ...extra,
  };
}

/**
 * Which sides show connection / quick-add dots when `el` is selected (Whimsical section 19).
 * Never shown on hover; only shown on single selection:
 * - Diagram shapes and icons: 4 dots at bounding-box midpoints.
 * - Sticky note: 1 dot at the right-edge midpoint.
 * - Wireframe rectangles/components, text, image, section, frame, connector, stroke: none.
 *   (Mind map nodes render their own 2 left/right quick-add dots when selected.)
 */
export function connectionDotSides(
  el: BoardElement,
  mode?: "diagram" | "wireframe" | "drawing",
): readonly Side[] {
  if (el.locked) return [];
  if (el.type === "shape") {
    if (el.wireframe || mode === "wireframe") return [];
    return ALL_SIDES;
  }
  if (el.type === "icon") return ALL_SIDES;
  if (el.type === "sticky") return ["right"];
  return [];
}

/** Elements a connector can attach to. */
export function isConnectable(el: BoardElement): boolean {
  return (
    el.type !== "connector" &&
    el.type !== "section" &&
    el.type !== "stroke" &&
    !(el.type === "wire" && (el.kind === "line" || el.kind === "annotation"))
  );
}

/** Upgrades elements saved by older versions (Phase 2/3 "rect") and fills missing fields. */
export function normalizeElement(raw: BoardElement): BoardElement {
  return normalizeNoteFields(upgradeElement(raw));
}

function upgradeElement(raw: BoardElement): BoardElement {
  const e = raw as BoardElement & { type: string; radius?: number; text?: string };
  if ((e.type as string) === "rect") {
    return {
      ...(e as unknown as ShapeElement),
      type: "shape",
      shape: "rect",
      radius: e.radius ?? 6,
      text: e.text ?? "",
      font: defaultFont(),
    };
  }
  if ((e.type === "shape" || e.type === "text" || e.type === "sticky") && !e.font)
    return { ...e, font: defaultFont() } as BoardElement;
  // Boards saved before the parity pass carry the old default look (1.5px #8a99a8 border, 6px
  // corners, 14px text). Bring those untouched defaults to Whimsical's current default look.
  if (e.type === "shape") {
    const sh = e as ShapeElement;
    const oldStroke = sh.style.stroke === "#8a99a8" && sh.style.strokeWidth === 1.5;
    if (oldStroke || sh.radius === 6 || sh.font?.size === 14) {
      return {
        ...sh,
        radius: sh.radius === 6 ? 2 : sh.radius,
        font: sh.font?.size === 14 ? { ...sh.font, size: 18 } : sh.font,
        style: oldStroke ? { ...sh.style, stroke: DIAGRAM_BORDER, strokeWidth: 2 } : sh.style,
      };
    }
  }
  if (e.type === "connector") {
    const c = e as ConnectorElement;
    if (c.style.stroke === "#4a5a69" && c.style.strokeWidth === 1.5)
      return { ...c, style: { ...c.style, stroke: CONNECTOR_COLOUR, strokeWidth: 4 } };
  }
  return normalizeNoteFields(e);
}

export function normalizeScene(d: SceneData): SceneData {
  const elements: SceneData["elements"] = {};
  for (const [id, el] of Object.entries(d.elements)) elements[id] = normalizeElement(el);
  return { elements, order: d.order };
}

export function makeIcon(name: string, r: Rect, variant: IconVariant, colour: string): IconElement {
  return {
    ...base(r),
    type: "icon",
    name,
    variant,
    style: { ...defaultStyle(), fill: "transparent", stroke: colour, strokeStyle: "solid", strokeWidth: 2 },
  };
}
