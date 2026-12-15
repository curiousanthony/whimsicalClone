/**
 * Data-driven left toolbar, modelled on Whimsical's (screenshots from Anthony, 15 Dec 2026).
 * Groups are separated by dividers. Tools with `phase` are shown but land in that phase.
 * `panel` tools open a wide dark panel attached to the toolbar (search + list with key chips).
 * `keys` with several entries are sequences, shown as "S then C".
 */
import type { BoardMode } from "./keyboard";

export type ToolIcon =
  | "diagram"
  | "wireframe"
  | "select"
  | "hand"
  | "shapes"
  | "sticky"
  | "mindmap"
  | "components"
  | "device"
  | "connector"
  | "text"
  | "icons"
  | "link"
  | "pencil"
  | "section"
  | "layout"
  | "plus";

export interface ToolDef {
  id: string;
  label: string;
  icon: ToolIcon;
  keys?: string[];
  phase?: number;
  /** Opens a tool panel with this id instead of arming a canvas tool. */
  panel?: string;
  /** Switches the board mode instead of arming a tool. */
  enterMode?: BoardMode;
}

export interface ModeDef {
  id: Exclude<BoardMode, "drawing">;
  label: string;
  icon: ToolIcon;
  keys: string[];
}

export const MODE_BUTTONS: ModeDef[] = [
  { id: "diagram", label: "Diagram mode", icon: "diagram", keys: ["Q"] },
  { id: "wireframe", label: "Wireframe mode", icon: "wireframe", keys: ["W"] },
];

const SELECT_GROUP: ToolDef[] = [
  { id: "select", label: "Select", icon: "select", keys: ["Esc"] },
  { id: "hand", label: "Hand", icon: "hand", keys: ["Space"] },
];

const SHARED_GROUP: ToolDef[] = [
  { id: "connector", label: "Connector", icon: "connector", keys: ["C"] },
  { id: "text", label: "Text", icon: "text", keys: ["T"] },
  { id: "icons", label: "Icons", icon: "icons", keys: ["X"], panel: "icons", phase: 8 },
  { id: "link", label: "Link", icon: "link", keys: ["K"], phase: 9 },
  { id: "pencil", label: "Pencil", icon: "pencil", keys: ["H"], enterMode: "drawing" },
  { id: "section", label: "Section", icon: "section", keys: ["."] },
  { id: "layout", label: "Layout", icon: "layout", phase: 9 },
  { id: "all", label: "All tools", icon: "plus", keys: ["/"], panel: "all" },
];

export const TOOL_GROUPS: Record<Exclude<BoardMode, "drawing">, ToolDef[][]> = {
  diagram: [
    SELECT_GROUP,
    [
      { id: "shapes", label: "Shapes", icon: "shapes", keys: ["S"], panel: "shapes" },
      { id: "sticky", label: "Sticky note", icon: "sticky", keys: ["N"] },
      { id: "mindmap", label: "Mind map", icon: "mindmap", keys: ["M"], phase: 5 },
    ],
    SHARED_GROUP,
  ],
  wireframe: [
    SELECT_GROUP,
    [
      { id: "components", label: "Components", icon: "components", keys: ["E"], panel: "components" },
      { id: "device", label: "Device frame", icon: "device", keys: ["F"], phase: 6 },
    ],
    SHARED_GROUP,
  ],
};

export interface PanelItem {
  id: string;
  label: string;
  keys?: string[];
  /** Canvas tool armed when picked; items without one arrive in `phase`. */
  tool?: string;
  phase?: number;
}

export interface PanelDef {
  id: string;
  search: string;
  items: PanelItem[];
}

export const PANELS: Record<string, PanelDef> = {
  shapes: {
    id: "shapes",
    search: "Search shapes",
    items: [
      { id: "rect", label: "Rectangle", keys: ["R"], tool: "rect" },
      { id: "pill", label: "Pill", keys: ["U"], tool: "pill" },
      { id: "oval", label: "Oval", keys: ["O"], tool: "oval" },
      { id: "diamond", label: "Diamond", keys: ["D"], tool: "diamond" },
      { id: "trapezoid", label: "Trapezoid", keys: ["A"], tool: "trapezoid" },
      { id: "triangle", label: "Triangle", keys: ["G"], tool: "triangle" },
      { id: "hexagon", label: "Hexagon", keys: ["S", "H"], tool: "hexagon" },
      { id: "cylinder", label: "Cylinder", keys: ["Y"], tool: "cylinder" },
      { id: "bracket", label: "Bracket", keys: ["B"], tool: "bracket" },
      { id: "star", label: "Star", keys: ["V"], tool: "star" },
      { id: "cloud", label: "Cloud", keys: ["J"], tool: "cloud" },
    ],
  },
  components: {
    id: "components",
    search: "Search components",
    items: [
      { id: "rect", label: "Rectangle", keys: ["R"], tool: "rect" },
      { id: "button", label: "Button", keys: ["B"], phase: 6 },
      { id: "link", label: "Link", phase: 6 },
      { id: "line", label: "Line", keys: ["L"], phase: 6 },
      { id: "annotation", label: "Annotation", keys: ["A"], phase: 6 },
      { id: "cross", label: "Cross", keys: ["S", "C"], phase: 6 },
      { id: "image", label: "Image", keys: ["G"], phase: 6 },
      { id: "input", label: "Text input", keys: ["P"], phase: 6 },
      { id: "avatar", label: "Avatar", keys: ["V"], phase: 6 },
      { id: "circle", label: "Circle", keys: ["O"], phase: 6 },
      { id: "checkbox", label: "Checkbox", phase: 6 },
      { id: "radio", label: "Radio button", phase: 6 },
      { id: "dropdown", label: "Dropdown", phase: 6 },
      { id: "tabs", label: "Tabs", phase: 6 },
      { id: "textarea", label: "Textarea", phase: 6 },
      { id: "slider", label: "Slider", phase: 6 },
      { id: "progress", label: "Progress bar", phase: 6 },
      { id: "table", label: "Table", phase: 6 },
      { id: "switch", label: "Switch", phase: 6 },
    ],
  },
  icons: { id: "icons", search: "Search icons", items: [] },
};

/** All tools (/): everything the toolbar and panels offer, searchable. */
PANELS.all = {
  id: "all",
  search: "Search all tools",
  items: [
    ...PANELS.shapes!.items,
    { id: "sticky", label: "Sticky note", keys: ["N"], tool: "sticky" },
    { id: "text", label: "Text", keys: ["T"], tool: "text" },
    { id: "connector", label: "Connector", keys: ["C"], tool: "connector" },
    { id: "section", label: "Section", keys: ["."], tool: "section" },
    { id: "mindmap", label: "Mind map", keys: ["M"], phase: 5 },
    { id: "wireframe", label: "Wireframe mode", keys: ["W"], tool: "mode:wireframe" },
    { id: "drawing", label: "Drawing mode", keys: ["H"], tool: "mode:drawing" },
    { id: "icons", label: "Icon", keys: ["X"], phase: 8 },
  ],
};

/** Tools armed from a panel keep that panel's toolbar button highlighted. */
export function panelOwning(tool: string): string | null {
  if (PANELS.shapes!.items.some((i) => i.tool === tool)) return "shapes";
  if (PANELS.components!.items.some((i) => i.tool === tool)) return "components";
  return null;
}

/** Drawing-mode toolbar (replaces the normal toolbar while drawing). */
export const DRAW_TOOLS = [
  { id: "marker", label: "Marker", keys: ["H"] },
  { id: "highlighter", label: "Highlighter", keys: ["⇧H"] },
  { id: "eraser", label: "Eraser", keys: ["E"] },
  { id: "lasso", label: "Selector", keys: ["S"] },
] as const;

export const DRAW_COLOURS = [
  "#293845",
  "#8a99a8",
  "#2f80ed",
  "#2c3e7a",
  "#7b4fe0",
  "#d6409f",
  "#14a38b",
  "#3aa14b",
  "#e0b000",
  "#f2711c",
  "#e5484d",
  "#ffffff",
];

export function keyLabel(keys: string[] | undefined): string {
  return keys ? keys.join(" then ") : "";
}
