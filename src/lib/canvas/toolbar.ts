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
  | "note"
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
  { id: "icons", label: "Icons", icon: "icons", keys: ["X"], panel: "icons" },
  { id: "link", label: "Link", icon: "link", keys: ["K"] },
  { id: "pencil", label: "Pencil", icon: "pencil", keys: ["H"], enterMode: "drawing" },
  { id: "section", label: "Section", icon: "section", keys: ["."] },
  { id: "layout", label: "Tidy up layout", icon: "layout" },
  { id: "all", label: "All tools", icon: "plus", keys: ["/"], panel: "all" },
];

export const TOOL_GROUPS: Record<Exclude<BoardMode, "drawing">, ToolDef[][]> = {
  diagram: [
    SELECT_GROUP,
    [
      { id: "shapes", label: "Shapes", icon: "shapes", keys: ["S"], panel: "shapes" },
      { id: "sticky", label: "Sticky note", icon: "sticky", keys: ["N"] },
      { id: "note", label: "Note", icon: "note", keys: ["I"] },
      { id: "mindmap", label: "Mind map", icon: "mindmap", keys: ["M"] },
    ],
    SHARED_GROUP,
  ],
  wireframe: [
    SELECT_GROUP,
    [
      { id: "components", label: "Components", icon: "components", keys: ["E"], panel: "components" },
      { id: "device", label: "Frame", icon: "device", keys: ["F"], panel: "devices" },
      { id: "note", label: "Note", icon: "note", keys: ["I"] },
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
      { id: "button", label: "Button", keys: ["B"], tool: "wire:button" },
      { id: "link", label: "Link", tool: "wire:link" },
      { id: "line", label: "Line", keys: ["L"], tool: "wire:line" },
      { id: "annotation", label: "Annotation", keys: ["A"], tool: "wire:annotation" },
      { id: "cross", label: "Cross", keys: ["S", "C"], tool: "wire:cross" },
      { id: "image", label: "Image", keys: ["G"], tool: "wire:image" },
      { id: "input", label: "Text input", keys: ["P"], tool: "wire:input" },
      { id: "avatar", label: "Avatar", keys: ["V"], tool: "wire:avatar" },
      { id: "circle", label: "Circle", keys: ["O"], tool: "wire:circle" },
      { id: "checkbox", label: "Checkbox", tool: "wire:checkbox" },
      { id: "radio", label: "Radio button", tool: "wire:radio" },
      { id: "dropdown", label: "Dropdown", tool: "wire:dropdown" },
      { id: "tabs", label: "Tabs", tool: "wire:tabs" },
      { id: "tabs-mobile", label: "Tabs, mobile", tool: "wire:tabs-mobile" },
      { id: "tabs-vertical", label: "Tabs, vertical", tool: "wire:tabs-vertical" },
      { id: "textarea", label: "Textarea", tool: "wire:textarea" },
      { id: "lorem", label: "Text, lorem", tool: "wire:lorem" },
      { id: "block", label: "Text, block", tool: "wire:block" },
      { id: "slider", label: "Slider", tool: "wire:slider" },
      { id: "progress", label: "Progress bar", tool: "wire:progress" },
      { id: "overlay", label: "Overlay", tool: "wire:overlay" },
      { id: "table", label: "Table", tool: "wire:table" },
      { id: "switch", label: "Switch", tool: "wire:switch" },
      { id: "tooltip", label: "Tooltip", tool: "wire:tooltip" },
      { id: "stars", label: "Stars", tool: "wire:stars" },
      { id: "video", label: "Video", tool: "wire:video" },
      { id: "map", label: "Map", tool: "wire:map" },
      { id: "tag", label: "Tag", tool: "wire:tag" },
    ],
  },
  devices: {
    id: "devices",
    search: "Search frames",
    items: [
      { id: "plain", label: "Plain", keys: ["1"], tool: "frame:plain" },
      { id: "window", label: "Window", keys: ["2"], tool: "frame:window" },
      { id: "iphone", label: "iPhone", keys: ["3"], tool: "frame:iphone" },
      { id: "android", label: "Android", keys: ["4"], tool: "frame:android" },
      { id: "tablet", label: "Tablet", keys: ["5"], tool: "frame:tablet" },
      { id: "watch", label: "Watch", keys: ["6"], tool: "frame:watch" },
      { id: "iphone-duo", label: "iPhone Duo", keys: ["7"], tool: "frame:iphone-duo" },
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
    { id: "note", label: "Note", keys: ["I"], tool: "note" },
    { id: "text", label: "Text", keys: ["T"], tool: "text" },
    { id: "connector", label: "Connector", keys: ["C"], tool: "connector" },
    { id: "section", label: "Section", keys: ["."], tool: "section" },
    { id: "mindmap", label: "Mind map", keys: ["M"], tool: "mindmap" },
    { id: "wireframe", label: "Wireframe mode", keys: ["W"], tool: "mode:wireframe" },
    // wireframe pieces work on any board; their letters only apply in wireframe mode, so no key chips here
    ...PANELS.devices!.items.map(({ keys: _k, ...i }) => i),
    ...PANELS.components!.items.filter((i) => i.tool?.startsWith("wire:")).map(({ keys: _k, ...i }) => i),
    { id: "drawing", label: "Drawing mode", keys: ["H"], tool: "mode:drawing" },
    { id: "icons", label: "Icon", keys: ["X"], tool: "icons" },
  ],
};

/** Tools armed from a panel keep that panel's toolbar button highlighted. */
export function panelOwning(tool: string): string | null {
  if (PANELS.shapes!.items.some((i) => i.tool === tool)) return "shapes";
  if (tool.startsWith("wire:")) return "components";
  if (tool.startsWith("frame:")) return "devices";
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
