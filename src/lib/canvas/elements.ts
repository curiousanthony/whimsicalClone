import { newId } from "./ids";
import { defaultStyle } from "./style";
import type {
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

/** Default sizes, multiples of the 12 px snap grid so new shapes line up. */
export const SHAPE_SIZES: Record<ShapeKind, { w: number; h: number }> = {
  rect: { w: 168, h: 96 },
  pill: { w: 168, h: 72 },
  oval: { w: 120, h: 120 },
  diamond: { w: 168, h: 108 },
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

export function defaultFont(size = 14): TextStyle {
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
  return { ...base(r), type: "shape", shape: kind, radius: 6, text: "", font: defaultFont(), ...extra };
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
    points: [
      { x: start.x, y: start.y },
      { x: end.x, y: end.y },
    ],
    style: { ...defaultStyle(), fill: "transparent", stroke: "#4a5a69", strokeWidth: 1.5 },
    ...extra,
  };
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
  return e;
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
