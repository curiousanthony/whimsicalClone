import type { ElementStyle, StrokeStyle } from "./types";

/** Whimsical-like default theme (hex values approximated from screenshots, spec §6). */
export const PALETTE: { name: string; fill: string; stroke: string }[] = [
  { name: "White", fill: "#ffffff", stroke: "#c4cfda" },
  { name: "Light grey", fill: "#eef2f5", stroke: "#8a99a8" },
  { name: "Grey", fill: "#d5dde4", stroke: "#5f6f7e" },
  { name: "Dark grey", fill: "#5f6f7e", stroke: "#293845" },
  { name: "Blue", fill: "#d9e9ff", stroke: "#2f80ed" },
  { name: "Navy", fill: "#d6dcf0", stroke: "#2c3e7a" },
  { name: "Violet", fill: "#e8e0fb", stroke: "#7b4fe0" },
  { name: "Pink", fill: "#fbe0f0", stroke: "#d6409f" },
  { name: "Teal", fill: "#d5f2ee", stroke: "#14a38b" },
  { name: "Green", fill: "#dcf3d9", stroke: "#3aa14b" },
  { name: "Ochre", fill: "#f6ecd2", stroke: "#b08a2e" },
  { name: "Brown", fill: "#f0dfd6", stroke: "#9b5b3d" },
  { name: "Red", fill: "#fde0de", stroke: "#e5484d" },
  { name: "Orange", fill: "#fde8d6", stroke: "#f2711c" },
  { name: "Yellow", fill: "#fff5c7", stroke: "#e0b000" },
];

export function defaultStyle(): ElementStyle {
  return { fill: "#ffffff", stroke: "#293845", strokeStyle: "solid", strokeWidth: 1.5, opacity: 1 };
}

/** Whimsical's shape styles: Fill, Outline, Dash, Transparent. */
export type ShapeStyleKind = "fill" | "border" | "dashed" | "transparent";

export const DIAGRAM_STROKE_WIDTH = 2;

/** Which style a shape currently shows (for the floating toolbar). */
export function styleKindOf(st: ElementStyle): ShapeStyleKind {
  if (st.strokeStyle === "dashed") return "dashed";
  if (st.fill === "transparent") return "transparent";
  if (st.strokeStyle === "none") return "fill";
  return "border";
}

export function applyStyleKind(colour: { fill: string; stroke: string }, kind: ShapeStyleKind): ElementStyle {
  const strokeStyle: StrokeStyle = kind === "dashed" ? "dashed" : kind === "fill" ? "none" : "solid";
  return {
    fill: kind === "fill" ? colour.stroke : kind === "transparent" ? "transparent" : colour.fill,
    stroke: colour.stroke,
    strokeStyle,
    strokeWidth: DIAGRAM_STROKE_WIDTH,
    opacity: 1,
  };
}

/** Exact 15 named wireframe/button swatches captured from Whimsical (4x4 grid with '+' custom slot). */
export const WHIMSICAL_COLORS: readonly { name: string; hex: string }[] = [
  { name: "White", hex: "#FFFFFF" },
  { name: "Smoke", hex: "#C4CFDA" },
  { name: "Gray", hex: "#798897" },
  { name: "Slate", hex: "#4D5D6C" },
  { name: "Blue", hex: "#2987D7" },
  { name: "Indigo", hex: "#655BF3" },
  { name: "Purple", hex: "#730FC3" },
  { name: "Pink", hex: "#BE36D3" },
  { name: "Mint", hex: "#26AFA0" },
  { name: "Green", hex: "#007A6F" },
  { name: "Brown", hex: "#897A5F" },
  { name: "Crimson", hex: "#A46767" },
  { name: "Red", hex: "#D5475B" },
  { name: "Orange", hex: "#E8843C" },
  { name: "Yellow", hex: "#F0C54F" },
] as const;
