/**
 * Wireframe mode (spec §1.8): device frames and low-fidelity components.
 * Greyscale on purpose, so a wireframe reads as a sketch of structure, not a visual design.
 * The look is this app's own; the element set and keys follow Whimsical's wireframes.
 */
import { drawIcon, hasIcon } from "./icons";
import {
  blockBarHeight,
  blockLineWords,
  generateLoremLayout,
  LOREM_PAD_TOP,
  LOREM_PAD_X,
  nextLoremSeed,
} from "./lorem";
import { newId } from "./ids";
import { defaultStyle } from "./style";
import { FONT_FAMILY, LINE_HEIGHT, fontCss, textWidth, wrapText } from "./text";
import type {
  BoardElement,
  DeviceKind,
  FrameElement,
  Rect,
  TextStyle,
  Point,
  Side,
  WireAvatarShape,
  WireButtonVariant,
  WireElement,
  WireFillStyle,
  WireIconSide,
  WireKind,
  WireShape,
  WireSize,
  WireState,
  WireTabItem,
  WireTableCell,
  WireTableStyle,
} from "./types";

export const WF = {
  ink: "#293845",
  line: "#b4bfca",
  soft: "#e9eef2",
  mid: "#d3dbe2",
  muted: "#8a99a8",
  disabledFill: "#f1f4f7",
  disabledLine: "#d3dbe2",
  disabledText: "#9fadba",
  focus: "#2f80ed",
  error: "#e5484d",
  link: "#2f6fd6",
  note: "#7b4fe0",
  frameBorder: "#c3cdd7",
  title: "#5f6f7e",
};

export const DEVICE_SIZES: Record<DeviceKind, { w: number; h: number }> = {
  plain: { w: 1080, h: 960 },
  window: { w: 1080, h: 960 },
  iphone: { w: 432, h: 892 },
  android: { w: 432, h: 892 },
  tablet: { w: 820, h: 1180 },
  watch: { w: 368, h: 448 },
  "iphone-duo": { w: 880, h: 892 },
  // older boards
  phone: { w: 375, h: 812 },
  desktop: { w: 1280, h: 800 },
};
export const DEVICE_LABELS: Record<DeviceKind, string> = {
  plain: "Plain",
  window: "Window",
  iphone: "iPhone",
  android: "Android",
  tablet: "Tablet",
  watch: "Watch",
  "iphone-duo": "iPhone Duo",
  phone: "iPhone",
  desktop: "Window",
};
const DEVICE_RADIUS: Record<DeviceKind, number> = {
  plain: 2,
  window: 8,
  iphone: 56,
  android: 40,
  tablet: 36,
  watch: 80,
  "iphone-duo": 56,
  phone: 56,
  desktop: 8,
};
/** Frame title sits above the frame, outside it. */
/** Frame title sits above the frame, outside it. */
export const FRAME_TITLE = { size: 13, height: 24 };

export const WIRE_SIZES: Record<WireKind, { w: number; h: number }> = {
  button: { w: 88, h: 40 },
  input: { w: 220, h: 40 },
  checkbox: { w: 108, h: 26 },
  radio: { w: 134, h: 26 },
  switch: { w: 44, h: 24 },
  avatar: { w: 48, h: 48 },
  image: { w: 240, h: 168 },
  line: { w: 240, h: 12 },
  annotation: { w: 48, h: 48 },
  link: { w: 56, h: 28 },
  cross: { w: 192, h: 96 },
  dropdown: { w: 220, h: 40 },
  tabs: { w: 84, h: 48 },
  "tabs-mobile": { w: 84, h: 48 },
  "tabs-vertical": { w: 140, h: 40 },
  textarea: { w: 240, h: 96 },
  slider: { w: 200, h: 24 },
  progress: { w: 192, h: 16 },
  table: { w: 220, h: 80 },
  lorem: { w: 300, h: 100 },
  block: { w: 300, h: 100 },
  circle: { w: 120, h: 120 },
  overlay: { w: 240, h: 168 },
  tooltip: { w: 68, h: 38 },
  stars: { w: 96, h: 16 },
  video: { w: 552, h: 312 },
  map: { w: 240, h: 168 },
  tag: { w: 47, h: 30 },
};

export const WIRE_LABELS: Record<WireKind, string> = {
  button: "Button",
  input: "Text input",
  checkbox: "Checkbox",
  radio: "Radio button",
  switch: "Switch",
  avatar: "Avatar",
  image: "Image",
  line: "Line",
  annotation: "Annotation",
  link: "Link",
  cross: "Cross",
  dropdown: "Dropdown",
  tabs: "Tabs",
  "tabs-mobile": "Tabs, mobile",
  "tabs-vertical": "Tabs, vertical",
  textarea: "Textarea",
  slider: "Slider",
  progress: "Progress bar",
  table: "Table",
  lorem: "Text, lorem",
  block: "Text, block",
  circle: "Circle",
  overlay: "Overlay",
  tooltip: "Tooltip",
  stars: "Stars",
  video: "Video",
  map: "Map",
  tag: "Tag",
};

export const WIRE_BUTTON_SIZE_ORDER: readonly WireSize[] = ["xs", "s", "m", "l", "xl", "xxl"];

export const WIRE_BUTTON_SIZES: Record<WireSize, { h: number; minW: number; font: number; icon: number }> = {
  xs: { h: 24, minW: 56, font: 11, icon: 12 },
  s: { h: 32, minW: 72, font: 13, icon: 14 },
  m: { h: 40, minW: 88, font: 14, icon: 16 },
  l: { h: 48, minW: 112, font: 16, icon: 18 },
  xl: { h: 56, minW: 136, font: 18, icon: 20 },
  xxl: { h: 68, minW: 164, font: 22, icon: 24 },
};

export const WIRE_BUTTON_LINK_HEIGHTS: Record<WireSize, number> = {
  xs: 18,
  s: 20,
  m: 24,
  l: 28,
  xl: 32,
  xxl: 38,
};

export const WIRE_INPUT_SIZES: Record<WireSize, { h: number; font: number; icon: number }> = {
  xs: { h: 26, font: 11, icon: 12 },
  s: { h: 32, font: 12, icon: 14 },
  m: { h: 40, font: 14, icon: 15 },
  l: { h: 48, font: 16, icon: 17 },
  xl: { h: 56, font: 18, icon: 19 },
  xxl: { h: 64, font: 20, icon: 22 },
};

export const WIRE_INPUT_MIN_WIDTHS: Record<WireSize, number> = {
  xs: 104,
  s: 128,
  m: 152,
  l: 176,
  xl: 200,
  xxl: 224,
};

export const WIRE_DROPDOWN_MIN_WIDTHS: Record<WireSize, number> = {
  xs: 64,
  s: 76,
  m: 90,
  l: 106,
  xl: 122,
  xxl: 140,
};

export const WIRE_SWITCH_SIZES: Record<WireSize, { w: number; h: number }> = {
  xs: { w: 30, h: 16 },
  s: { w: 36, h: 20 },
  m: { w: 44, h: 24 },
  l: { w: 52, h: 28 },
  xl: { w: 62, h: 34 },
  xxl: { w: 74, h: 40 },
};

export const WIRE_PROGRESS_HEIGHTS: Record<WireSize, number> = {
  xs: 8,
  s: 12,
  m: 16,
  l: 20,
  xl: 24,
  xxl: 30,
};

export const WIRE_SLIDER_HEIGHTS: Record<WireSize, { h: number; track: number; knob: number }> = {
  xs: { h: 16, track: 3, knob: 6 },
  s: { h: 20, track: 4, knob: 7 },
  m: { h: 24, track: 5, knob: 8.5 },
  l: { h: 28, track: 6, knob: 10 },
  xl: { h: 34, track: 7, knob: 12 },
  xxl: { h: 40, track: 8, knob: 14 },
};

export const WIRE_TAB_SIZES: Record<
  WireSize,
  { h: number; mobileH: number; vertRowH: number; font: number }
> = {
  xs: { h: 32, mobileH: 40, vertRowH: 28, font: 11 },
  s: { h: 40, mobileH: 48, vertRowH: 34, font: 12 },
  m: { h: 48, mobileH: 56, vertRowH: 40, font: 14 },
  l: { h: 56, mobileH: 66, vertRowH: 48, font: 16 },
  xl: { h: 64, mobileH: 76, vertRowH: 56, font: 18 },
  xxl: { h: 76, mobileH: 88, vertRowH: 66, font: 22 },
};

export const WIRE_AVATAR_SIZES: Record<WireSize, number> = {
  xs: 24,
  s: 32,
  m: 48,
  l: 64,
  xl: 80,
  xxl: 96,
};

export const WIRE_TAG_SIZES: Record<WireSize, { h: number; font: number; padX: number; icon: number }> = {
  xs: { h: 20, font: 12, padX: 7, icon: 10 },
  s: { h: 24, font: 14, padX: 9, icon: 12 },
  m: { h: 30, font: 18, padX: 11, icon: 14 },
  l: { h: 36, font: 21, padX: 13, icon: 16 },
  xl: { h: 42, font: 25, padX: 15, icon: 18 },
  xxl: { h: 50, font: 30, padX: 18, icon: 20 },
};

export const WIRE_TOOLTIP_SIZES: Record<
  WireSize,
  { font: number; padX: number; padY: number; arrow: number }
> = {
  xs: { font: 12, padX: 10, padY: 5, arrow: 5 },
  s: { font: 15, padX: 13, padY: 7, arrow: 6 },
  m: { font: 17, padX: 15, padY: 8, arrow: 7 },
  l: { font: 20, padX: 17, padY: 10, arrow: 8 },
  xl: { font: 23, padX: 19, padY: 12, arrow: 9 },
  xxl: { font: 28, padX: 23, padY: 14, arrow: 10 },
};

export const WIRE_STARS_SIZES: Record<WireSize, { star: number; gap: number }> = {
  xs: { star: 12, gap: 2 },
  s: { star: 14, gap: 3 },
  m: { star: 16, gap: 4 },
  l: { star: 20, gap: 5 },
  xl: { star: 26, gap: 6 },
  xxl: { star: 33, gap: 9 },
};

export const DEFAULT_MOBILE_TAB_ICONS = ["house", "search", "bell", "user", "heart", "settings"] as const;

export const WIRE_BUTTON_ICONS = [
  "arrow-right",
  "plus",
  "check",
  "download",
  "search",
  "mail",
  "lock",
  "star",
  "heart",
  "settings",
  "shopping-cart",
  "trash",
] as const;

export const WIRE_INPUT_ICONS = ["search", "mail", "lock", "user", "calendar", "phone"] as const;

const DEFAULT_TEXT: Partial<Record<WireKind, string>> = {
  button: "Button",
  input: "",
  checkbox: "Checkbox",
  radio: "Radio Button",
  link: "Link",
  dropdown: "",
  tabs: "Tab",
  "tabs-mobile": "Tab",
  "tabs-vertical": "Tab",
  textarea: "",
  table: "",
  annotation: "",
  tooltip: "Tooltip",
  tag: "Tag",
};

/** Components whose primary text can be edited (Enter or double-click). */
export function wireHasLabel(kind: WireKind): boolean {
  return kind in DEFAULT_TEXT;
}

/** Components that support the "Add label" toggle (separate editable label above component). */
export function wireSupportsAddLabel(kind: WireKind): boolean {
  return (
    kind === "input" ||
    kind === "textarea" ||
    kind === "dropdown" ||
    kind === "checkbox" ||
    kind === "radio" ||
    kind === "slider" ||
    kind === "progress" ||
    kind === "stars"
  );
}

/** Whether a wireframe element can currently enter text editing on Enter / double-click. */
export function wireCanEditText(el: WireElement): boolean {
  if (wireHasLabel(el.kind)) return true;
  if ((el.kind === "slider" || el.kind === "progress" || el.kind === "stars") && el.showLabel) return true;
  return false;
}

/** How a wireframe component can be resized on the canvas (matches Whimsical). */
export function wireResizeMode(el: WireElement): "none" | "horizontal" | "both" {
  switch (el.kind) {
    case "switch":
    case "tag":
    case "tooltip":
    case "stars":
      return "none";
    case "input":
    case "dropdown":
    case "button":
    case "link":
    case "checkbox":
    case "radio":
    case "slider":
    case "progress":
    case "tabs":
    case "tabs-mobile":
    case "tabs-vertical":
      return "horizontal";
    default:
      return "both";
  }
}

/** Wireframe components whose size is controlled by text/size presets rather than resize handles. */
export function wireHasNoCornerHandles(el: WireElement): boolean {
  return wireResizeMode(el) === "none";
}

/** Minimum canvas dimensions for a wireframe component so nothing can be squeezed into a sliver. */
export function wireMinSize(el: WireElement): { w: number; h: number } {
  const sz = wireSizeOf(el);
  switch (el.kind) {
    case "input":
      return { w: WIRE_INPUT_MIN_WIDTHS[sz], h: WIRE_INPUT_SIZES[sz].h };
    case "dropdown":
      return { w: WIRE_DROPDOWN_MIN_WIDTHS[sz], h: WIRE_INPUT_SIZES[sz].h };
    case "button":
    case "link": {
      const v = buttonVariant(el);
      const spec = WIRE_BUTTON_SIZES[sz];
      return v === "text" ? { w: 36, h: WIRE_BUTTON_LINK_HEIGHTS[sz] } : { w: spec.minW, h: spec.h };
    }
    case "checkbox":
    case "radio": {
      const spec = WIRE_INPUT_SIZES[sz];
      const boxS = Math.round(spec.font * 1.25);
      return { w: 56, h: Math.max(boxS + 8, Math.ceil(spec.font * LINE_HEIGHT + 6)) };
    }
    case "switch": {
      const spec = WIRE_SWITCH_SIZES[sz];
      return { w: spec.w, h: spec.h };
    }
    case "slider":
      return { w: 64, h: WIRE_SLIDER_HEIGHTS[sz].h };
    case "progress":
      return { w: 64, h: WIRE_PROGRESS_HEIGHTS[sz] };
    case "tabs":
      return { w: Math.max(56, tabItemsOf(el).length * 48), h: WIRE_TAB_SIZES[sz].h };
    case "tabs-mobile":
      return { w: Math.max(56, tabItemsOf(el).length * 48), h: WIRE_TAB_SIZES[sz].mobileH };
    case "tabs-vertical":
      return { w: 80, h: WIRE_TAB_SIZES[sz].vertRowH * tabItemsOf(el).length };
    case "avatar":
      return { w: 24, h: 24 };
    case "textarea":
      return { w: 120, h: 64 };
    case "table":
      return { w: 120, h: 56 };
    case "lorem":
    case "block":
      return { w: 80, h: 36 };
    case "annotation":
      return { w: 48, h: 48 };
    case "tag":
      return { w: 36, h: WIRE_TAG_SIZES[sz].h };
    case "stars": {
      const spec = WIRE_STARS_SIZES[sz];
      return { w: spec.star * 5 + spec.gap * 4, h: spec.star };
    }
    case "line":
      return { w: 12, h: 12 };
    default:
      return { w: 32, h: 32 };
  }
}

export const isWireTool = (t: string) => t.startsWith("wire:");
export const isFrameTool = (t: string) => t.startsWith("frame:");
export const wireKindOf = (t: string) => t.slice(5) as WireKind;
export const deviceOf = (t: string) => t.slice(6) as DeviceKind;

export function buttonVariant(el: WireElement): WireButtonVariant {
  if (el.kind === "link") {
    return el.variant === "solid" || el.variant === "outline" || el.variant === "text" ? el.variant : "text";
  }
  return el.variant === "outline" || el.variant === "text" ? el.variant : "solid";
}

export function wireStateOf(el: WireElement): WireState {
  if (el.kind === "switch") {
    if (el.state === "on" || el.state === "off" || el.state === "disabled" || el.state === "disabled-on") {
      return el.state;
    }
    if (el.disabled) return el.checked ? "disabled-on" : "disabled";
    return el.checked ? "on" : "off";
  }
  if (el.kind === "checkbox" || el.kind === "radio") {
    if (
      el.state === "normal" ||
      el.state === "selected" ||
      (el.kind === "checkbox" && el.state === "indeterminate") ||
      el.state === "focused" ||
      el.state === "error" ||
      el.state === "disabled" ||
      el.state === "disabled-selected"
    ) {
      if (el.state === "normal" && el.checked) return el.disabled ? "disabled-selected" : "selected";
      return el.state;
    }
    if (el.disabled) return el.checked ? "disabled-selected" : "disabled";
    return el.checked ? "selected" : "normal";
  }
  if (el.disabled) return "disabled";
  return el.state ?? "normal";
}

export function isWireDisabled(el: WireElement): boolean {
  const st = wireStateOf(el);
  return !!el.disabled || st === "disabled" || st === "disabled-selected" || st === "disabled-on";
}

export function wireSizeOf(el: WireElement): WireSize {
  if (el.size && el.size in WIRE_BUTTON_SIZES) return el.size;
  return el.kind === "tabs-mobile" || el.kind === "tooltip" ? "s" : "m";
}

export function avatarShapeOf(el: WireElement): WireAvatarShape {
  const s = wireShapeOf(el);
  return s === "rect" ? "square" : "circle";
}

export function wireShapeOf(el: WireElement): WireShape {
  if (el.wireShape === "rect" || el.wireShape === "pill" || el.wireShape === "circle") return el.wireShape;
  if (el.kind === "avatar") return el.avatarShape === "square" ? "rect" : "circle";
  if (el.kind === "circle") return "circle";
  return "rect";
}

export function wireFillStyleOf(el: WireElement): WireFillStyle {
  if (
    el.fillStyle === "fill" ||
    el.fillStyle === "outline" ||
    el.fillStyle === "dash" ||
    el.fillStyle === "transparent"
  ) {
    return el.fillStyle;
  }
  if (el.kind === "annotation" || el.kind === "circle") return "outline";
  return "fill";
}

export function wireTableStyleOf(el: WireElement): WireTableStyle {
  if (
    el.tableStyle === "plain-header" ||
    el.tableStyle === "contrasting-header" ||
    el.tableStyle === "alternating-rows" ||
    el.tableStyle === "without-header" ||
    el.tableStyle === "filled-without-header"
  ) {
    return el.tableStyle;
  }
  return "plain-header";
}

export const cells = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** Structured dropdown options: row 0 = displayed value, rows 1..N = menu options. */
export function dropdownOptionsOf(el: WireElement): string[] {
  if (Array.isArray(el.dropdownOptions) && el.dropdownOptions.length > 0) {
    return el.dropdownOptions;
  }
  const legacyOpts = el.options ? cells(el.options) : [];
  if (legacyOpts.length > 0) {
    const first = el.text || "";
    return first ? [first, ...legacyOpts.filter((o) => o !== first)] : legacyOpts;
  }
  return [el.text || ""];
}

/**
 * Dropdown options below the main box stay visible on the canvas whenever extra options have
 * been added (or when explicitly opened), matching Whimsical.
 */
export function dropdownShowsMenu(el: WireElement): boolean {
  if (el.kind !== "dropdown" || isWireDisabled(el)) return false;
  if (el.open) return true;
  return dropdownOptionsOf(el)
    .slice(1)
    .some((s) => s.trim().length > 0);
}

/** Structured per-tab items, seamlessly migrating legacy comma-separated `text`. */
export function tabItemsOf(el: WireElement): WireTabItem[] {
  if (Array.isArray(el.tabItems) && el.tabItems.length > 0) {
    return el.tabItems;
  }
  const rawNames = cells(el.text);
  const names = rawNames.length > 0 ? rawNames : ["Tab"];
  const act = Math.max(0, Math.min(names.length - 1, el.activeTab ?? 0));
  return names.map((labelText, idx) => {
    const item: WireTabItem = {
      label: labelText,
      state: idx === act ? "selected" : "normal",
    };
    if (el.kind === "tabs-mobile" && el.showIcons !== false) {
      item.icon = tabIconAt(el, idx);
      item.iconSide = "top";
    }
    return item;
  });
}

export function tabNamesOf(el: WireElement): string[] {
  return tabItemsOf(el).map((t) => t.label);
}

export function activeTabOf(el: WireElement): number {
  const items = tabItemsOf(el);
  const idx = items.findIndex((t) => t.state === "selected");
  if (idx >= 0) return idx;
  return Math.max(0, Math.min(items.length - 1, el.activeTab ?? 0));
}

export function tabIconAt(el: WireElement, idx: number): string {
  const custom = el.tabItems?.[idx]?.icon ?? el.tabIcons?.[idx];
  if (custom && hasIcon(custom)) return custom;
  return DEFAULT_MOBILE_TAB_ICONS[idx % DEFAULT_MOBILE_TAB_ICONS.length]!;
}

/** World rect of a single tab at `idx`. */
export function tabRectAt(el: WireElement, idx: number): Rect {
  const items = tabItemsOf(el);
  const count = Math.max(1, items.length);
  const safeIdx = Math.max(0, Math.min(count - 1, idx));
  if (el.kind === "tabs-vertical") {
    const rowH = el.h / count;
    return { x: el.x, y: el.y + safeIdx * rowH, w: el.w, h: rowH };
  }
  const tabW = el.w / count;
  return { x: el.x + safeIdx * tabW, y: el.y, w: tabW, h: el.h };
}

/** Tabs, like Whimsical's, carry an add handle at the end while one tab is being edited. */
export const MAX_WIRE_TABS = 8;

export function isWireTabs(el: BoardElement | null | undefined): el is WireElement {
  return (
    !!el &&
    el.type === "wire" &&
    (el.kind === "tabs" || el.kind === "tabs-mobile" || el.kind === "tabs-vertical")
  );
}

/** Centre of the end handle, attached to the selection outline (screen coordinates). */
export function tabEndHandlePoint(el: WireElement, b: Rect): Point {
  return el.kind === "tabs-vertical"
    ? { x: Math.round(b.x) + Math.round(b.w) / 2 + 0.5, y: Math.round(b.y) + Math.round(b.h) + 0.5 }
    : { x: Math.round(b.x) + Math.round(b.w) + 0.5, y: Math.round(b.y) + Math.round(b.h) / 2 + 0.5 };
}

/** Generous screen-space hit area, narrowed near the corner resize handles. */
export function tabEndHandleHit(el: WireElement, b: Rect, p: Point): boolean {
  const vertical = el.kind === "tabs-vertical";
  const h = tabEndHandlePoint(el, b);
  const along = Math.abs(vertical ? p.x - h.x : p.y - h.y);
  const outward = vertical ? p.y - h.y : p.x - h.x;
  if (outward < -12 || outward > 18) return false;
  const length = vertical ? b.w : b.h;
  const alongLimit = Math.min(12, Math.max(Math.min(length, 6), length / 2 - 4));
  return along <= alongLimit;
}

/** Structured 2D table cells, seamlessly migrating legacy comma-separated header `text`. */
export function tableRowsOf(el: WireElement): WireTableCell[][] {
  if (Array.isArray(el.tableRows) && el.tableRows.length > 0 && el.tableRows[0]!.length > 0) {
    return el.tableRows;
  }
  const legacyHeaders = cells(el.text);
  if (legacyHeaders.length > 0) {
    const cols = legacyHeaders.length;
    const totalRows = Math.max(2, Math.floor(el.h / 36));
    const rows: WireTableCell[][] = [legacyHeaders.map((t) => ({ text: t }))];
    for (let r = 1; r < totalRows; r++) {
      rows.push(Array.from({ length: cols }, () => ({ text: "" })));
    }
    return rows;
  }
  return [
    [{ text: "" }, { text: "" }],
    [{ text: "" }, { text: "" }],
  ];
}

/** World rect of a single table cell (row, col). */
export function tableCellRect(el: WireElement, row: number, col: number): Rect {
  const rows = tableRowsOf(el);
  const rCount = Math.max(1, rows.length);
  const cCount = Math.max(1, rows[0]?.length ?? 1);
  const r = Math.max(0, Math.min(rCount - 1, row));
  const c = Math.max(0, Math.min(cCount - 1, col));
  const colW = el.w / cCount;
  const rowH = el.h / rCount;
  return { x: el.x + c * colW, y: el.y + r * rowH, w: colW, h: rowH };
}

export function tableAddColPos(el: WireElement): Point {
  return { x: el.x + el.w + 14, y: el.y + el.h / 2 };
}

export function tableAddRowPos(el: WireElement): Point {
  return { x: el.x + el.w / 2, y: el.y + el.h + 14 };
}

/** World endpoints of a wireframe Line element. */
export function lineEndpointsOf(el: WireElement): { p1: Point; p2: Point } {
  if (el.p1 && el.p2) {
    return {
      p1: { x: el.x + el.p1.x, y: el.y + el.p1.y },
      p2: { x: el.x + el.p2.x, y: el.y + el.p2.y },
    };
  }
  if (el.h > el.w) {
    return {
      p1: { x: el.x + el.w / 2, y: el.y },
      p2: { x: el.x + el.w / 2, y: el.y + el.h },
    };
  }
  return {
    p1: { x: el.x, y: el.y + el.h / 2 },
    p2: { x: el.x + el.w, y: el.y + el.h / 2 },
  };
}

/** Builds a bounding-box + relative endpoint patch for a Line from two world points. */
export function linePatchFromPoints(a: Point, b: Point): Partial<WireElement> {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x, b.x);
  const maxY = Math.max(a.y, b.y);
  const w = Math.max(12, maxX - minX);
  const h = Math.max(12, maxY - minY);
  const ox = maxX - minX < 12 ? (a.x + b.x) / 2 - 6 : minX;
  const oy = maxY - minY < 12 ? (a.y + b.y) / 2 - 6 : minY;
  return {
    x: ox,
    y: oy,
    w,
    h,
    p1: { x: a.x - ox, y: a.y - oy },
    p2: { x: b.x - ox, y: b.y - oy },
  };
}

const LINE_SNAP_RAD = (10 * Math.PI) / 180;

/**
 * Snaps `target` to exact horizontal or vertical relative to `anchor` when within ~10°
 * of either axis. Holding Shift (`freeAngle = true`) disables snapping for free angles.
 */
export function snapLinePoint(anchor: Point, target: Point, freeAngle = false): Point {
  if (freeAngle) return target;
  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  if (Math.hypot(dx, dy) < 1) return target;
  const ang = Math.atan2(Math.abs(dy), Math.abs(dx));
  if (ang <= LINE_SNAP_RAD) return { x: target.x, y: anchor.y };
  if (ang >= Math.PI / 2 - LINE_SNAP_RAD) return { x: anchor.x, y: target.y };
  return target;
}

export function progressHandlePos(el: WireElement): Point {
  const v = Math.max(0, Math.min(1, el.value));
  return { x: el.x + el.w * v, y: el.y + el.h + 12 };
}

export function sliderKnobPos(el: WireElement): Point {
  const spec = WIRE_SLIDER_HEIGHTS[wireSizeOf(el)];
  const r = spec.knob;
  const v = Math.max(0, Math.min(1, el.value));
  return { x: el.x + r + Math.max(0, el.w - r * 2) * v, y: el.y + el.h / 2 };
}

export function annotationArrowTip(el: WireElement): Point {
  if (el.arrowTarget) {
    return { x: el.x + el.arrowTarget.x, y: el.y + el.arrowTarget.y };
  }
  return { x: el.x + el.w + 20, y: el.y + el.h / 2 };
}

/**
 * Point on the annotation box boundary facing `tip`, via ray-box intersection from the
 * box center so the arrow always exits from the side or corner toward its tip and never
 * crosses the box. Returns null when the tip is inside the box.
 */
export function annotationArrowStart(el: WireElement, tip: Point = annotationArrowTip(el)): Point | null {
  const cx = el.x + el.w / 2;
  const cy = el.y + el.h / 2;
  const dx = tip.x - cx;
  const dy = tip.y - cy;
  const hw = el.w / 2;
  const hh = el.h / 2;
  if (Math.abs(dx) <= hw && Math.abs(dy) <= hh) return null;
  const tx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
  const ty = dy !== 0 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return { x: cx + dx * t, y: cy + dy * t };
}

export function tooltipArrowSideOf(el: WireElement): Side {
  if (
    el.arrowSide === "top" ||
    el.arrowSide === "right" ||
    el.arrowSide === "bottom" ||
    el.arrowSide === "left"
  ) {
    return el.arrowSide;
  }
  return "bottom";
}

export function tooltipArrowOffsetOf(el: WireElement): number {
  const v = typeof el.arrowOffset === "number" && Number.isFinite(el.arrowOffset) ? el.arrowOffset : 0.22;
  return Math.max(0.12, Math.min(0.88, v));
}

export function tooltipBubbleRect(el: WireElement): Rect {
  const side = tooltipArrowSideOf(el);
  const arrow = WIRE_TOOLTIP_SIZES[wireSizeOf(el)].arrow;
  if (side === "top") return { x: el.x, y: el.y + arrow, w: el.w, h: Math.max(16, el.h - arrow) };
  if (side === "bottom") return { x: el.x, y: el.y, w: el.w, h: Math.max(16, el.h - arrow) };
  if (side === "left") return { x: el.x + arrow, y: el.y, w: Math.max(24, el.w - arrow), h: el.h };
  return { x: el.x, y: el.y, w: Math.max(24, el.w - arrow), h: el.h };
}

export function tooltipArrowTip(el: WireElement): Point {
  const side = tooltipArrowSideOf(el);
  const off = tooltipArrowOffsetOf(el);
  const b = tooltipBubbleRect(el);
  const arrow = WIRE_TOOLTIP_SIZES[wireSizeOf(el)].arrow;
  const pad = Math.min(12, (side === "top" || side === "bottom" ? b.w : b.h) * 0.25);
  if (side === "bottom") {
    const cx = b.x + pad + Math.max(0, b.w - pad * 2) * off;
    return { x: cx, y: b.y + b.h + arrow };
  }
  if (side === "top") {
    const cx = b.x + pad + Math.max(0, b.w - pad * 2) * off;
    return { x: cx, y: b.y - arrow };
  }
  if (side === "left") {
    const cy = b.y + pad + Math.max(0, b.h - pad * 2) * off;
    return { x: b.x - arrow, y: cy };
  }
  const cy = b.y + pad + Math.max(0, b.h - pad * 2) * off;
  return { x: b.x + b.w + arrow, y: cy };
}

export function tooltipArrowHandlePos(el: WireElement): Point {
  const side = tooltipArrowSideOf(el);
  const tip = tooltipArrowTip(el);
  const gap = 8;
  if (side === "bottom") return { x: tip.x, y: tip.y + gap };
  if (side === "top") return { x: tip.x, y: tip.y - gap };
  if (side === "left") return { x: tip.x - gap, y: tip.y };
  return { x: tip.x + gap, y: tip.y };
}

export function tooltipArrowOffsetFromPoint(el: WireElement, p: Point): number {
  const side = tooltipArrowSideOf(el);
  const b = tooltipBubbleRect(el);
  const pad = Math.min(12, (side === "top" || side === "bottom" ? b.w : b.h) * 0.25);
  if (side === "top" || side === "bottom") {
    const span = Math.max(1, b.w - pad * 2);
    return Math.max(0.12, Math.min(0.88, (p.x - (b.x + pad)) / span));
  }
  const span = Math.max(1, b.h - pad * 2);
  return Math.max(0.12, Math.min(0.88, (p.y - (b.y + pad)) / span));
}

export function tooltipBoundsForText(
  el: WireElement,
  text: string,
  size: WireSize = wireSizeOf(el),
  side: Side = tooltipArrowSideOf(el),
): { w: number; h: number } {
  const spec = WIRE_TOOLTIP_SIZES[size];
  const font: TextStyle = { ...el.font, size: spec.font };
  const rawLines = (text || "Tooltip").split("\n");
  const maxLineW = Math.max(24, ...rawLines.map((ln) => Math.ceil(textWidth(ln || " ", font))));
  const bw = Math.max(44, maxLineW + spec.padX * 2);
  const bh = Math.max(24, Math.ceil(rawLines.length * spec.font * LINE_HEIGHT) + spec.padY * 2);
  if (side === "left" || side === "right") return { w: bw + spec.arrow, h: bh };
  return { w: bw, h: bh + spec.arrow };
}

export function starsRatingOf(el: WireElement): number {
  const r = typeof el.rating === "number" && Number.isFinite(el.rating) ? el.rating : 4;
  return Math.max(0, Math.min(5, Math.round(r)));
}

export function starsHandlePos(el: WireElement): Point {
  const r = starsRatingOf(el);
  const spec = WIRE_STARS_SIZES[wireSizeOf(el)];
  const step = spec.star + spec.gap;
  const cx = r === 0 ? el.x : el.x + r * spec.star + Math.max(0, r - 1) * spec.gap - spec.star / 2;
  const clamped = Math.max(el.x, Math.min(el.x + el.w, r === 0 ? el.x + 2 : cx + step * 0.35));
  return { x: clamped, y: el.y + el.h + 10 };
}

export function starsRatingFromX(el: WireElement, worldX: number): number {
  const ratio = (worldX - el.x) / Math.max(1, el.w);
  return Math.max(0, Math.min(5, Math.round(ratio * 5)));
}

export function tagBoundsForText(
  el: WireElement,
  text: string,
  size: WireSize = wireSizeOf(el),
  icon: string | undefined = el.icon,
): { w: number; h: number } {
  const spec = WIRE_TAG_SIZES[size];
  const font: TextStyle = { ...el.font, size: spec.font };
  const tw = Math.ceil(textWidth(text || "Tag", font));
  const iconExtra = icon && hasIcon(icon) ? spec.icon + 6 : 0;
  return {
    w: Math.max(36, tw + spec.padX * 2 + iconExtra),
    h: spec.h,
  };
}

/** Stars label metrics matched to Whimsical (M: 15 px bold label, 22 px band above the stars). */
export function starsLabelFontSize(el: WireElement): number {
  const star = WIRE_STARS_SIZES[wireSizeOf(el)].star;
  return Math.max(10, Math.round((star * 15) / 16));
}

export function starsLabelBand(el: WireElement): number {
  return Math.round((WIRE_STARS_SIZES[wireSizeOf(el)].star * 22) / 16);
}

export function wireLabelRect(el: WireElement): Rect | null {
  if (!el.showLabel) return null;
  if (el.kind === "stars") {
    const band = starsLabelBand(el);
    return { x: el.x, y: el.y - band, w: Math.max(el.w, 120), h: band };
  }
  return { x: el.x, y: el.y - 24, w: Math.max(el.w, 120), h: 20 };
}

export function buttonSizePatch(
  el: WireElement,
  size: WireSize,
  variantOverride?: WireButtonVariant,
): Partial<WireElement> {
  const spec = WIRE_BUTTON_SIZES[size];
  const font: TextStyle = { ...el.font, size: spec.font };
  const v = variantOverride ?? buttonVariant(el);
  if (v === "text") {
    // The renderer needs the icon, a 6 px gap and 4 px of padding on each side.
    const pad = el.icon ? spec.icon + 14 : 18;
    const needed = Math.ceil(textWidth(el.text || " ", font)) + pad;
    return {
      size,
      h: WIRE_BUTTON_LINK_HEIGHTS[size],
      w: Math.max(36, needed),
      font,
    };
  }
  const pad = el.icon ? 52 : 32;
  const needed = Math.ceil(textWidth(el.text || " ", font)) + pad;
  return {
    size,
    h: spec.h,
    w: Math.max(spec.minW, needed),
    font,
  };
}

/** Switching a Button or Link between Fill, Outline, and Link updates height and width to match Whimsical. */
export function buttonVariantPatch(el: WireElement, variant: WireButtonVariant): Partial<WireElement> {
  const sz = wireSizeOf(el);
  const sized = buttonSizePatch(el, sz, variant);
  return {
    variant,
    h: sized.h,
    w: variant === "text" ? sized.w : Math.max(el.w, sized.w ?? el.w),
  };
}

/** Universal XS..XXL size patch for any sized wireframe component. */
export function wireSizePatch(el: WireElement, size: WireSize): Partial<WireElement> {
  switch (el.kind) {
    case "button":
      return buttonSizePatch(el, size);
    case "link": {
      const spec = WIRE_BUTTON_SIZES[size];
      const font: TextStyle = { ...el.font, size: spec.font };
      const v = buttonVariant(el);
      const pad = v === "text" ? (el.icon ? spec.icon + 14 : 12) : el.icon ? 52 : 32;
      const needed = Math.ceil(textWidth(el.text || "Link", font)) + pad;
      return {
        size,
        h: v === "text" ? WIRE_BUTTON_LINK_HEIGHTS[size] : spec.h,
        w: Math.max(v === "text" ? 36 : spec.minW, needed),
        font,
      };
    }
    case "input": {
      const spec = WIRE_INPUT_SIZES[size];
      return {
        size,
        w: Math.max(el.w, WIRE_INPUT_MIN_WIDTHS[size]),
        h: spec.h,
        font: { ...el.font, size: spec.font },
      };
    }
    case "dropdown": {
      const spec = WIRE_INPUT_SIZES[size];
      return {
        size,
        w: Math.max(el.w, WIRE_DROPDOWN_MIN_WIDTHS[size]),
        h: spec.h,
        font: { ...el.font, size: spec.font },
      };
    }
    case "textarea": {
      const spec = WIRE_INPUT_SIZES[size];
      const minH = spec.h * 2 + 24;
      return { size, h: Math.max(el.h, minH), font: { ...el.font, size: spec.font } };
    }
    case "checkbox":
    case "radio": {
      const spec = WIRE_INPUT_SIZES[size];
      const font: TextStyle = { ...el.font, size: spec.font };
      const boxS = Math.round(spec.font * 1.25);
      const needed = Math.ceil(textWidth(el.text || " ", font)) + boxS + 18;
      return {
        size,
        h: Math.max(boxS + 8, Math.ceil(spec.font * LINE_HEIGHT + 6)),
        w: Math.max(needed, 64),
        font,
      };
    }
    case "switch": {
      const spec = WIRE_SWITCH_SIZES[size];
      return { size, w: spec.w, h: spec.h };
    }
    case "slider": {
      const spec = WIRE_SLIDER_HEIGHTS[size];
      return { size, h: spec.h };
    }
    case "progress": {
      return { size, h: WIRE_PROGRESS_HEIGHTS[size] };
    }
    case "tabs": {
      const spec = WIRE_TAB_SIZES[size];
      return { size, h: spec.h, font: { ...el.font, size: spec.font } };
    }
    case "tabs-mobile": {
      const spec = WIRE_TAB_SIZES[size];
      return { size, h: spec.mobileH, font: { ...el.font, size: Math.max(10, spec.font - 2) } };
    }
    case "tabs-vertical": {
      const spec = WIRE_TAB_SIZES[size];
      const count = tabItemsOf(el).length;
      return { size, h: spec.vertRowH * count, font: { ...el.font, size: spec.font } };
    }
    case "table": {
      const spec = WIRE_INPUT_SIZES[size];
      const rows = tableRowsOf(el);
      const rowH = Math.max(28, spec.h + 4);
      return { size, h: rows.length * rowH, font: { ...el.font, size: spec.font } };
    }
    case "annotation": {
      const spec = WIRE_INPUT_SIZES[size];
      return { size, font: { ...el.font, size: spec.font } };
    }
    case "avatar":
      return avatarSizePatch(size);
    case "tooltip": {
      const spec = WIRE_TOOLTIP_SIZES[size];
      const b = tooltipBoundsForText(el, el.text, size);
      return { size, w: b.w, h: b.h, font: { ...el.font, size: spec.font } };
    }
    case "stars": {
      const spec = WIRE_STARS_SIZES[size];
      return { size, w: spec.star * 5 + spec.gap * 4, h: spec.star };
    }
    case "tag": {
      const spec = WIRE_TAG_SIZES[size];
      const b = tagBoundsForText(el, el.text, size, el.icon);
      return { size, w: b.w, h: b.h, font: { ...el.font, size: spec.font } };
    }
    default:
      return { size };
  }
}

/** Width a button/link needs once it shows an icon, without shrinking a wider user-set width. */
export function buttonIconPatch(el: WireElement, icon: string | undefined): Partial<WireElement> {
  if (!icon) return { icon: undefined };
  const needed = Math.ceil(textWidth(el.text || " ", el.font)) + 52;
  return { icon, w: Math.max(el.w, needed) };
}

/**
 * Painted extent of a wireframe component (includes separate label above, open dropdown menu,
 * progress handle, annotation arrow tip).
 */
export function wireVisualRect(el: BoardElement): Rect {
  if (el.type !== "wire") return { x: el.x, y: el.y, w: el.w, h: el.h };
  let minX = el.x;
  let minY = el.y;
  let maxX = el.x + el.w;
  let maxY = el.y + el.h;

  if (el.showLabel) {
    if (el.kind === "stars") {
      const band = starsLabelBand(el);
      minY = Math.min(minY, el.y - band);
      const lw = textWidth(el.label || "Label", {
        size: starsLabelFontSize(el),
        bold: true,
        align: "left",
      });
      maxX = Math.max(maxX, el.x + 2 + lw + 2);
    } else {
      minY = Math.min(minY, el.y - 26);
      maxX = Math.max(maxX, el.x + 120);
    }
  }
  if (dropdownShowsMenu(el)) {
    const opts = dropdownOptionsOf(el);
    const menuRows = Math.max(1, opts.length > 1 ? opts.length - 1 : 2);
    const rowH = Math.max(30, el.h - 4);
    const menuH = menuRows * rowH;
    maxY = Math.max(maxY, el.y + el.h + 4 + menuH);
  }
  if (el.kind === "progress" || el.kind === "stars") {
    maxY = Math.max(maxY, el.y + el.h + 20);
  }
  if (el.kind === "tooltip") {
    const hp = tooltipArrowHandlePos(el);
    minX = Math.min(minX, hp.x - 8);
    minY = Math.min(minY, hp.y - 8);
    maxX = Math.max(maxX, hp.x + 8);
    maxY = Math.max(maxY, hp.y + 8);
  }
  if (el.kind === "annotation") {
    const tip = annotationArrowTip(el);
    minX = Math.min(minX, tip.x - 10);
    minY = Math.min(minY, tip.y - 10);
    maxX = Math.max(maxX, tip.x + 10);
    maxY = Math.max(maxY, tip.y + 10);
    if (el.showAuthor !== false) {
      maxY = Math.max(maxY, el.y + el.h + 24);
    }
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function avatarSizePatch(size: WireSize): Partial<WireElement> {
  const s = WIRE_AVATAR_SIZES[size];
  return { size, w: s, h: s };
}

export function addTabPatch(el: WireElement, afterIdx?: number): Partial<WireElement> {
  const items = [...tabItemsOf(el)];
  if (items.length >= MAX_WIRE_TABS) return {};
  const insertAt = afterIdx !== undefined ? Math.min(items.length, afterIdx + 1) : items.length;
  const nextItem: WireTabItem = {
    label: "",
    state: "normal",
  };
  items.splice(insertAt, 0, nextItem);
  const patch: Partial<WireElement> = {
    tabItems: items,
    text: items.map((t) => t.label).join(", "),
  };
  if (el.kind === "tabs-vertical") {
    const rowH = Math.max(32, Math.round(el.h / Math.max(1, items.length - 1)));
    patch.h = rowH * items.length;
  } else {
    const perTabW = Math.max(68, Math.round(el.w / Math.max(1, items.length - 1)));
    patch.w = perTabW * items.length;
  }
  return patch;
}

export function removeTabPatch(el: WireElement, idx?: number): Partial<WireElement> {
  const items = [...tabItemsOf(el)];
  if (items.length <= 1) return {};
  const rem = idx !== undefined ? Math.max(0, Math.min(items.length - 1, idx)) : items.length - 1;
  items.splice(rem, 1);
  if (!items.some((t) => t.state === "selected") && items.length > 0) {
    items[Math.min(rem, items.length - 1)] = {
      ...items[Math.min(rem, items.length - 1)]!,
      state: "selected",
    };
  }
  const patch: Partial<WireElement> = {
    tabItems: items,
    text: items.map((t) => t.label).join(", "),
    activeTab: Math.max(
      0,
      items.findIndex((t) => t.state === "selected"),
    ),
  };
  if (el.kind === "tabs-vertical") {
    const rowH = Math.max(32, Math.round(el.h / (items.length + 1)));
    patch.h = Math.max(36, rowH * items.length);
  } else {
    const perTabW = Math.max(64, Math.round(el.w / (items.length + 1)));
    patch.w = Math.max(64, perTabW * items.length);
  }
  return patch;
}

export function tableColsPatch(el: WireElement, delta: 1 | -1, atCol?: number): Partial<WireElement> {
  const rows = tableRowsOf(el).map((r) => [...r]);
  const cols = rows[0]?.length ?? 2;
  if (delta === 1) {
    if (cols >= 10) return {};
    const insertAt = atCol !== undefined ? Math.max(0, Math.min(cols, atCol)) : cols;
    for (const r of rows) r.splice(insertAt, 0, { text: "" });
    const colW = Math.max(70, Math.round(el.w / cols));
    return { tableRows: rows, w: el.w + colW };
  }
  if (cols <= 1) return {};
  const remAt = atCol !== undefined ? Math.max(0, Math.min(cols - 1, atCol)) : cols - 1;
  for (const r of rows) r.splice(remAt, 1);
  const colW = Math.round(el.w / cols);
  return { tableRows: rows, w: Math.max(80, el.w - colW) };
}

export function tableRowsPatch(el: WireElement, delta: 1 | -1, atRow?: number): Partial<WireElement> {
  const rows = tableRowsOf(el).map((r) => [...r]);
  const cols = rows[0]?.length ?? 2;
  const rowH = Math.max(32, Math.round(el.h / rows.length));
  if (delta === 1) {
    if (rows.length >= 20) return {};
    const insertAt = atRow !== undefined ? Math.max(0, Math.min(rows.length, atRow)) : rows.length;
    rows.splice(
      insertAt,
      0,
      Array.from({ length: cols }, () => ({ text: "" })),
    );
    return { tableRows: rows, h: el.h + rowH };
  }
  if (rows.length <= 1) return {};
  const remAt = atRow !== undefined ? Math.max(0, Math.min(rows.length - 1, atRow)) : rows.length - 1;
  rows.splice(remAt, 1);
  return { tableRows: rows, h: Math.max(36, el.h - rowH) };
}

function baseOf(r: Rect) {
  return {
    id: newId("e"),
    x: r.x,
    y: r.y,
    w: r.w,
    h: r.h,
    rotation: 0 as const,
    groupIds: [],
    locked: false,
    style: { ...defaultStyle(), fill: "#ffffff", stroke: WF.line, strokeWidth: 1.5 },
  };
}

function wireFont(kind: WireKind): TextStyle {
  if (kind === "button") return { size: 14, bold: true, align: "center" };
  if (kind === "annotation") return { size: 14, bold: false, align: "left" };
  if (kind === "tabs-mobile") return { size: 11, bold: false, align: "center" };
  if (kind === "avatar") return { size: 14, bold: true, align: "center" };
  if (kind === "tooltip") return { size: 15, bold: false, align: "center" };
  if (kind === "tag") return { size: 18, bold: false, align: "center" };
  if (kind === "lorem" || kind === "block") return { size: 18, bold: false, align: "left" };
  return { size: 14, bold: false, align: "left" };
}

export function makeWire(kind: WireKind, r: Rect, extra: Partial<WireElement> = {}): WireElement {
  const defaults: Partial<WireElement> = { size: kind === "tabs-mobile" || kind === "tooltip" ? "s" : "m" };
  if (kind === "button") {
    defaults.variant = "solid";
    defaults.state = "normal";
  }
  if (kind === "link") {
    defaults.variant = "text";
    defaults.state = "normal";
  }
  if (kind === "input" || kind === "textarea") {
    defaults.state = "normal";
    defaults.placeholder = true;
    defaults.showLabel = false;
  }
  if (kind === "dropdown") {
    defaults.state = "normal";
    defaults.showLabel = false;
    defaults.dropdownOptions = [""];
  }
  if (kind === "checkbox" || kind === "radio") {
    defaults.state = "normal";
    defaults.checked = false;
    defaults.showLabel = false;
  }
  if (kind === "switch") {
    defaults.state = "on";
    defaults.checked = true;
  }
  if (kind === "slider" || kind === "progress") {
    defaults.value = 0.5;
    defaults.showLabel = false;
  }
  if (kind === "tabs") {
    defaults.activeTab = 0;
    defaults.tabItems = [{ label: "Tab", state: "selected" }];
  }
  if (kind === "tabs-mobile") {
    defaults.activeTab = 0;
    defaults.showIcons = true;
    defaults.tabIcons = ["house"];
    defaults.tabItems = [{ label: "Tab", icon: "house", iconSide: "top", state: "selected" }];
  }
  if (kind === "tabs-vertical") {
    defaults.activeTab = 0;
    defaults.tabItems = [{ label: "Tab", state: "selected" }];
  }
  if (kind === "table") {
    defaults.tableStyle = "plain-header";
    defaults.tableRows = [
      [{ text: "" }, { text: "" }],
      [{ text: "" }, { text: "" }],
    ];
  }
  if (kind === "avatar") {
    defaults.wireShape = "circle";
    defaults.avatarShape = "circle";
    defaults.fillStyle = "fill";
    defaults.icon = "user";
  }
  if (kind === "image") {
    defaults.wireShape = "rect";
    defaults.fillStyle = "fill";
    defaults.icon = "image";
  }
  // Lines keep no stored endpoints until an end is dragged: lineEndpointsOf then follows the
  // final box, so drag creation and vertical click placement span the whole line.
  if (kind === "annotation") {
    defaults.fillStyle = "outline";
    defaults.showAuthor = false;
    defaults.showNumber = true;
    defaults.annotationNumber = 1;
    defaults.authorName = "Anthony";
  }
  if (kind === "lorem" || kind === "block") {
    defaults.seed = nextLoremSeed();
  }
  if (kind === "circle") {
    defaults.wireShape = "circle";
    defaults.fillStyle = "outline";
  }
  if (kind === "video") {
    defaults.wireShape = "rect";
    defaults.fillStyle = "fill";
  }
  if (kind === "tooltip") {
    defaults.arrowSide = "bottom";
    defaults.arrowOffset = 0.22;
  }
  if (kind === "stars") {
    defaults.rating = 4;
    defaults.showLabel = false;
  }
  if (kind === "tag") {
    defaults.fillStyle = "fill";
  }
  const base = baseOf(r);
  if (kind === "annotation") {
    base.style = { ...base.style, stroke: "#9333ea" };
  }
  if (kind === "cross") {
    base.style = { ...base.style, stroke: "#e5484d" };
  }
  if (kind === "circle") {
    base.style = { ...base.style, stroke: "#ffffff" };
  }
  return {
    ...base,
    type: "wire",
    kind,
    text: DEFAULT_TEXT[kind] ?? "",
    font: wireFont(kind),
    checked: kind === "switch",
    value: 0.5,
    ...defaults,
    ...extra,
  };
}

export function makeFrame(device: DeviceKind, r: Rect, extra: Partial<FrameElement> = {}): FrameElement {
  return {
    ...baseOf(r),
    type: "frame",
    device,
    text: DEVICE_LABELS[device],
    style: { ...defaultStyle(), fill: "#ffffff", stroke: WF.frameBorder, strokeWidth: 1 },
    ...extra,
  };
}

/**
 * Width a component needs for its label: links, checkboxes and radios hug their text;
 * buttons only grow. Returns null when the width stays.
 */
export function fitWidth(el: WireElement, text: string, font: TextStyle = el.font): number | null {
  const tw = Math.ceil(textWidth(text || " ", font));
  switch (el.kind) {
    case "link": {
      const v = buttonVariant(el);
      const pad =
        v === "text" ? (el.icon ? WIRE_BUTTON_SIZES[wireSizeOf(el)].icon + 14 : 12) : el.icon ? 52 : 32;
      return Math.max(v === "text" ? 36 : WIRE_BUTTON_SIZES[wireSizeOf(el)].minW, tw + pad);
    }
    case "checkbox":
    case "radio": {
      const boxS = Math.round(font.size * 1.25);
      return Math.max(56, tw + boxS + 18);
    }
    case "button": {
      const v = buttonVariant(el);
      const pad =
        v === "text" ? (el.icon ? WIRE_BUTTON_SIZES[wireSizeOf(el)].icon + 14 : 12) : el.icon ? 52 : 32;
      const minW = v === "text" ? 36 : WIRE_BUTTON_SIZES[wireSizeOf(el)].minW;
      return Math.max(el.w, minW, tw + pad);
    }
    case "tag": {
      return tagBoundsForText(el, text).w;
    }
    case "tooltip": {
      return tooltipBoundsForText(el, text).w;
    }
    case "annotation": {
      if (!text.trim()) return Math.max(48, el.w);
      const prefix = (el.showNumber ? 24 : 0) + (el.icon ? 22 : 0) + 24;
      return Math.max(el.w, 48, tw + prefix);
    }
    default:
      return null;
  }
}

export const isVerticalLine = (el: WireElement) => el.kind === "line" && el.h > el.w;

export function wireTextBox(el: WireElement): { box: Rect; valign: "top" | "middle"; colour: string } {
  const { x, y, w, h } = el;
  const tinted = !!el.style.stroke && el.style.stroke.toLowerCase() !== WF.line.toLowerCase();
  const accent = tinted ? el.style.stroke : null;
  const dis = isWireDisabled(el);
  switch (el.kind) {
    case "button": {
      const v = buttonVariant(el);
      const colour =
        v === "solid"
          ? dis
            ? WF.disabledText
            : accent && !isDark(accent)
              ? WF.ink
              : "#ffffff"
          : dis
            ? WF.disabledText
            : (accent ?? WF.ink);
      return { box: { x: x + 8, y, w: Math.max(16, w - 16), h }, valign: "middle", colour };
    }
    case "link": {
      const v = buttonVariant(el);
      const colour =
        v === "solid"
          ? dis
            ? WF.disabledText
            : accent && !isDark(accent)
              ? WF.ink
              : "#ffffff"
          : dis
            ? WF.disabledText
            : (accent ?? WF.ink);
      return {
        box: { x: x + (v === "text" ? 4 : 8), y, w: Math.max(16, w - (v === "text" ? 8 : 16)), h },
        valign: "middle",
        colour,
      };
    }
    case "input": {
      const lead = el.icon ? 34 : 12;
      const isPh = el.placeholder !== false;
      const colour = dis ? WF.disabledText : isPh ? WF.muted : WF.ink;
      return { box: { x: x + lead, y, w: Math.max(16, w - lead - 12), h }, valign: "middle", colour };
    }
    case "dropdown":
      return {
        box: { x: x + 12, y, w: Math.max(16, w - 36), h },
        valign: "middle",
        colour: dis ? WF.disabledText : WF.ink,
      };
    case "textarea": {
      const lead = el.icon ? 34 : 12;
      const isPh = el.placeholder !== false;
      return {
        box: { x: x + lead, y: y + 10, w: Math.max(16, w - lead - 12), h: Math.max(16, h - 20) },
        valign: "top",
        colour: dis ? WF.disabledText : isPh ? WF.muted : WF.ink,
      };
    }
    case "checkbox":
    case "radio": {
      const boxS = Math.round(el.font.size * 1.25);
      const left = boxS + 10;
      return {
        box: { x: x + left, y, w: Math.max(16, w - left - 2), h },
        valign: "middle",
        colour: dis ? WF.disabledText : WF.ink,
      };
    }
    case "annotation": {
      const fillSt = wireFillStyleOf(el);
      const col = accent ?? "#9333ea";
      const colour = fillSt === "fill" && isDark(col) ? "#ffffff" : WF.ink;
      const left = (el.showNumber ? 24 : 0) + (el.icon ? 22 : 0) + 12;
      return {
        box: { x: x + left, y: y + 10, w: Math.max(24, w - left - 12), h: Math.max(16, h - 20) },
        valign: "top",
        colour,
      };
    }
    case "tabs":
    case "tabs-mobile":
    case "tabs-vertical":
      return { box: tabRectAt(el, activeTabOf(el)), valign: "middle", colour: WF.ink };
    case "table":
      return { box: tableCellRect(el, 0, 0), valign: "middle", colour: WF.ink };
    case "tooltip": {
      const b = tooltipBubbleRect(el);
      const col = accent ?? "#4d5d6c";
      const colour = isDark(col) ? "#ffffff" : WF.ink;
      return {
        box: { x: b.x + 6, y: b.y + 4, w: Math.max(16, b.w - 12), h: Math.max(14, b.h - 8) },
        valign: "middle",
        colour,
      };
    }
    case "tag": {
      const fillSt = wireFillStyleOf(el);
      const col = accent ?? "#4d5d6c";
      const spec = WIRE_TAG_SIZES[wireSizeOf(el)];
      const iconPad = el.icon && hasIcon(el.icon) ? spec.icon + 6 : 0;
      const colour = fillSt === "outline" ? col : isDark(col) ? "#ffffff" : WF.ink;
      return {
        box: { x: x + spec.padX + iconPad, y, w: Math.max(16, w - spec.padX * 2 - iconPad), h },
        valign: "middle",
        colour,
      };
    }
    default:
      return { box: { x, y, w, h }, valign: "middle", colour: WF.ink };
  }
}

const BEZEL = "#9fadba";
const BEZEL_DOT = "#8f9eac";

function isDark(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 < 145;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: Rect,
  font: TextStyle,
  colour: string,
  zoom: number,
  valign: "top" | "middle" = "middle",
) {
  if (!text || font.size * zoom < 2) return;
  const lines = wrapText(text, Math.max(8, box.w), font);
  const lh = font.size * LINE_HEIGHT;
  const totalH = lines.length * lh;
  const startY = valign === "middle" ? box.y + (box.h - totalH) / 2 + lh / 2 : box.y + lh / 2;
  ctx.save();
  ctx.font = fontCss(font);
  ctx.fillStyle = colour;
  ctx.textBaseline = "middle";
  ctx.textAlign = font.align;
  const ax = font.align === "center" ? box.x + box.w / 2 : font.align === "right" ? box.x + box.w : box.x;
  lines.forEach((line, i) => ctx.fillText(line, ax, startY + i * lh));
  ctx.restore();
}

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: Rect,
  font: TextStyle,
  colour: string,
  zoom: number,
  valign: "top" | "middle" = "middle",
) {
  if (!text) return;
  drawText(ctx, text, box, font, colour, zoom, valign);
}

function singleLineLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: Rect,
  font: TextStyle,
  colour: string,
  zoom: number,
) {
  if (!text || box.w <= 4 || font.size * zoom < 2) return;
  ctx.save();
  ctx.font = `${font.bold ? 600 : 400} ${font.size}px ${FONT_FAMILY}`;
  ctx.fillStyle = colour;
  ctx.textBaseline = "middle";
  ctx.textAlign = font.align;
  let out = text;
  if (ctx.measureText(out).width > box.w) {
    const ell = "…";
    const chars = Array.from(out);
    let lo = 0;
    let hi = chars.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(chars.slice(0, mid).join("") + ell).width <= box.w) lo = mid;
      else hi = mid - 1;
    }
    out = lo > 0 ? chars.slice(0, lo).join("") + ell : ell;
  }
  const ax = font.align === "center" ? box.x + box.w / 2 : font.align === "right" ? box.x + box.w : box.x;
  ctx.fillText(out, ax, box.y + box.h / 2 + 0.5);
  ctx.restore();
}

function drawWireIcon(
  ctx: CanvasRenderingContext2D,
  name: string,
  r: Rect,
  colour: string,
  variant: "outline" | "filled" = "outline",
) {
  if (typeof Path2D === "undefined" || !hasIcon(name)) return;
  drawIcon(ctx, name, r, colour, variant);
}

function drawAboveLabel(ctx: CanvasRenderingContext2D, el: WireElement, zoom: number, hideLabel: boolean) {
  if (!el.showLabel || hideLabel) return;
  const r = wireLabelRect(el);
  if (!r) return;
  const dis = isWireDisabled(el);
  if (el.kind === "stars") {
    // Whimsical draws the stars label bold, left aligned, ~2 px in from the left edge.
    const size = starsLabelFontSize(el);
    ctx.save();
    ctx.font = `600 ${size}px ${FONT_FAMILY}`;
    const tinted = !!el.style.stroke && el.style.stroke.toLowerCase() !== WF.line.toLowerCase();
    ctx.fillStyle = dis ? WF.disabledText : tinted ? el.style.stroke : "#4d5d6c";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    const band = r.h;
    ctx.fillText(el.label || "Label", el.x + 2, el.y - band + Math.round(band * 0.72));
    ctx.restore();
    return;
  }
  singleLineLabel(
    ctx,
    el.label || "Label",
    r,
    { size: 13, bold: true, align: "left" },
    dis ? WF.disabledText : WF.ink,
    zoom,
  );
}

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(100, 116, 139, ${alpha})`;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Whimsical's map placeholder: a 30-degree rotated street grid (40 px pitch, 8 px white streets)
 * whose 32 px blocks are sometimes merged into 2x1, 1x2, 2x2 or 3x1 blocks. The layout repeats
 * every 9 cells along each grid axis and is anchored to the component's top-left corner, so
 * resizing reveals or crops the same pattern instead of scaling it.
 * Each entry is [column, row, width in cells, height in cells] of a merged block in one 9x9 tile.
 */
const MAP_TILE: readonly (readonly [number, number, number, number])[] = [
  [1, 1, 2, 2],
  [3, 3, 2, 1],
  [5, 3, 2, 2],
  [0, 4, 2, 1],
  [4, 5, 3, 1],
  [0, 6, 2, 2],
  [2, 6, 1, 2],
  [7, 6, 1, 2],
  [8, 6, 1, 2],
  [5, 7, 2, 1],
  [3, 8, 2, 1],
];
const MAP_PITCH = 40;
const MAP_STREET = 8;
const MAP_TILE_CELLS = 9;

function drawWireMap(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.clip();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, w, h);
  // Measured offset: the reference pattern sits 1 px right and 1 px down from the ideal grid origin.
  ctx.translate(x + 1, y + 1);
  const cos = Math.cos(Math.PI / 6);
  const sin = Math.sin(Math.PI / 6);
  // Grid axes: columns run 30 degrees above the horizontal toward the right, rows 60 degrees below.
  ctx.transform(cos, -sin, sin, cos, 0, 0);
  ctx.fillStyle = "#eff2f5";
  // Only cover the grid cells that can intersect the component: map its four corners into grid space.
  const corners: [number, number][] = [
    [-1, -1],
    [w + 1, -1],
    [-1, h + 1],
    [w + 1, h + 1],
  ];
  // Inverse of the 30-degree rotation.
  const gx = corners.map(([cx, cy]) => cx * cos + -cy * sin);
  const gy = corners.map(([cx, cy]) => cx * sin + cy * cos);
  const pad = MAP_PITCH * 2;
  const i0 = Math.floor((Math.min(...gx) - pad) / MAP_PITCH);
  const i1 = Math.ceil((Math.max(...gx) + pad) / MAP_PITCH);
  const j0 = Math.floor((Math.min(...gy) - pad) / MAP_PITCH);
  const j1 = Math.ceil((Math.max(...gy) + pad) / MAP_PITCH);
  const block = MAP_PITCH - MAP_STREET;
  const merged = new Set<string>();
  for (const [ci, cj, cw, ch] of MAP_TILE)
    for (let di = 0; di < cw; di++) for (let dj = 0; dj < ch; dj++) merged.add(`${ci + di},${cj + dj}`);
  const rects: [number, number, number, number][] = [];
  for (let ci = i0; ci <= i1; ci++) {
    for (let cj = j0; cj <= j1; cj++) {
      const mi = ((ci % MAP_TILE_CELLS) + MAP_TILE_CELLS) % MAP_TILE_CELLS;
      const mj = ((cj % MAP_TILE_CELLS) + MAP_TILE_CELLS) % MAP_TILE_CELLS;
      const entry = MAP_TILE.find(([ti, tj]) => ti === mi && tj === mj);
      if (entry) rects.push([ci, cj, entry[2], entry[3]]);
      else if (!merged.has(`${mi},${mj}`)) rects.push([ci, cj, 1, 1]);
    }
  }
  for (const [ci, cj, cw, ch] of rects) {
    const gx = MAP_PITCH * ci;
    const gy = MAP_PITCH * cj;
    ctx.fillRect(gx, gy, block + (cw - 1) * MAP_PITCH, block + (ch - 1) * MAP_PITCH);
  }
  ctx.restore();
}

export function drawWire(
  ctx: CanvasRenderingContext2D,
  el: WireElement,
  zoom: number,
  editing: boolean,
  editingPart?: "text" | "label" | { tab: number } | { cell: { row: number; col: number } } | null,
  dropdownPass: "all" | "control" | "menu" = "all",
) {
  const x = el.x;
  const y = el.y;
  const w = el.w;
  const h = el.h;
  const lw = 1.5;
  ctx.lineWidth = lw;
  const tinted = !!el.style.stroke && el.style.stroke.toLowerCase() !== WF.line.toLowerCase();
  const accent = tinted ? el.style.stroke : null;
  const dis = isWireDisabled(el);
  const st = wireStateOf(el);
  ctx.strokeStyle = dis ? WF.disabledLine : (accent ?? WF.line);
  if (el.style.strokeStyle === "dashed") ctx.setLineDash([6, 4]);
  const editingText = editing && editingPart !== "label";
  const editingLabel = editing && editingPart === "label";
  const showText = !editingText && wireHasLabel(el.kind);
  const t = wireTextBox(el);

  drawAboveLabel(ctx, el, zoom, editingLabel);

  switch (el.kind) {
    case "button":
    case "link": {
      const v = buttonVariant(el);
      const isLinkText = v === "text";
      if (!isLinkText) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 4);
        if (v === "solid") {
          const bg = dis ? WF.mid : (accent ?? "#4d5d6c");
          ctx.fillStyle = bg;
          ctx.fill();
          if (!dis && (bg.toLowerCase() === "#ffffff" || bg.toLowerCase() === "#fff")) {
            ctx.strokeStyle = WF.line;
            ctx.stroke();
          }
        } else if (v === "outline") {
          // Whimsical Outline button keeps a transparent background and uses the button's slate/accent stroke
          if (dis) {
            ctx.fillStyle = WF.disabledFill;
            ctx.fill();
          }
          ctx.strokeStyle = dis ? WF.disabledLine : (accent ?? "#4d5d6c");
          ctx.stroke();
        } else if (dis) {
          ctx.fillStyle = "rgba(159, 173, 186, 0.08)";
          ctx.fill();
        }
      }
      if (showText) {
        const iconSpec = WIRE_BUTTON_SIZES[wireSizeOf(el)].icon;
        const hasIc = !!el.icon && hasIcon(el.icon) && typeof Path2D !== "undefined";
        const padX = isLinkText ? 4 : 8;
        if (hasIc) {
          const gap = 6;
          const tw = Math.min(
            Math.max(8, w - iconSpec - gap - padX * 2),
            Math.ceil(textWidth(el.text || "", el.font)),
          );
          const total = tw + iconSpec + gap;
          const startX = x + (w - total) / 2;
          const side = el.iconSide ?? "left";
          const iy = y + (h - iconSpec) / 2;
          if (side === "right") {
            singleLineLabel(
              ctx,
              el.text,
              { x: startX, y, w: tw, h },
              { ...el.font, align: "left" },
              t.colour,
              zoom,
            );
            drawWireIcon(ctx, el.icon!, { x: startX + tw + gap, y: iy, w: iconSpec, h: iconSpec }, t.colour);
          } else {
            drawWireIcon(ctx, el.icon!, { x: startX, y: iy, w: iconSpec, h: iconSpec }, t.colour);
            singleLineLabel(
              ctx,
              el.text,
              { x: startX + iconSpec + gap, y, w: tw, h },
              { ...el.font, align: "left" },
              t.colour,
              zoom,
            );
          }
        } else {
          singleLineLabel(
            ctx,
            el.text,
            { x: x + padX, y, w: Math.max(8, w - padX * 2), h },
            { ...el.font, align: "center" },
            t.colour,
            zoom,
          );
        }
        // Whimsical does not underline Link buttons or text-style links.
      }
      break;
    }

    case "input": {
      const border =
        st === "error" ? WF.error : st === "focused" ? WF.focus : dis ? WF.disabledLine : WF.line;
      if (st === "focused") {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 6);
        ctx.strokeStyle = "rgba(41, 135, 215, 0.28)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = st === "focused" || st === "error" ? 2 : 1.5;
      ctx.stroke();
      if (el.icon && hasIcon(el.icon)) {
        const isz = WIRE_INPUT_SIZES[wireSizeOf(el)].icon;
        drawWireIcon(
          ctx,
          el.icon,
          { x: x + 10, y: y + (h - isz) / 2, w: isz, h: isz },
          dis ? WF.disabledText : WF.muted,
        );
      }
      if (showText && el.text) {
        singleLineLabel(ctx, el.text, t.box, { ...el.font, align: "left" }, t.colour, zoom);
      }
      if (st === "focused" && !editingText) {
        const tw = el.text ? Math.min(t.box.w - 4, textWidth(el.text, el.font)) : 0;
        const cx = t.box.x + tw + 1;
        const ch = Math.min(h - 10, el.font.size * 1.25);
        ctx.beginPath();
        ctx.moveTo(cx, y + (h - ch) / 2);
        ctx.lineTo(cx, y + (h + ch) / 2);
        ctx.strokeStyle = WF.focus;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      break;
    }

    case "textarea": {
      const border =
        st === "error" ? WF.error : st === "focused" ? WF.focus : dis ? WF.disabledLine : WF.line;
      if (st === "focused") {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 6);
        ctx.strokeStyle = "rgba(41, 135, 215, 0.28)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = st === "focused" || st === "error" ? 2 : 1.5;
      ctx.stroke();
      if (el.icon && hasIcon(el.icon)) {
        const isz = WIRE_INPUT_SIZES[wireSizeOf(el)].icon;
        drawWireIcon(
          ctx,
          el.icon,
          { x: x + 10, y: y + 10, w: isz, h: isz },
          dis ? WF.disabledText : WF.muted,
        );
      }
      // Subtle resize grip at bottom-right
      ctx.beginPath();
      ctx.moveTo(x + w - 10, y + h - 4);
      ctx.lineTo(x + w - 4, y + h - 10);
      ctx.moveTo(x + w - 6, y + h - 4);
      ctx.lineTo(x + w - 4, y + h - 6);
      ctx.strokeStyle = WF.mid;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (showText && el.text) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(t.box.x, t.box.y, Math.max(0, t.box.w), Math.max(0, t.box.h));
        ctx.clip();
        label(ctx, el.text, t.box, el.font, t.colour, zoom, "top");
        ctx.restore();
      }
      if (st === "focused" && !editingText) {
        const tw = el.text ? Math.min(t.box.w - 4, textWidth(el.text.split("\n")[0] ?? "", el.font)) : 0;
        const cx = t.box.x + tw + 1;
        ctx.beginPath();
        ctx.moveTo(cx, t.box.y + 1);
        ctx.lineTo(cx, t.box.y + el.font.size * 1.2);
        ctx.strokeStyle = WF.focus;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      break;
    }

    case "dropdown": {
      const border =
        st === "error" ? WF.error : st === "focused" ? WF.focus : dis ? WF.disabledLine : WF.line;
      if (st === "focused") {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 6);
        ctx.strokeStyle = "rgba(41, 135, 215, 0.28)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = st === "focused" || st === "error" ? 2 : 1.5;
      ctx.stroke();
      // Up/down double chevron on the right (matching Whimsical dropdown-toolbar.png)
      const cx = x + w - 16;
      const cy = y + h / 2;
      ctx.fillStyle = dis ? WF.disabledText : WF.ink;
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, cy - 2);
      ctx.lineTo(cx, cy - 6);
      ctx.lineTo(cx + 3.5, cy - 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, cy + 2);
      ctx.lineTo(cx, cy + 6);
      ctx.lineTo(cx + 3.5, cy + 2);
      ctx.closePath();
      ctx.fill();
      const opts = dropdownOptionsOf(el);
      const displayed = el.text || opts[0] || "";
      if (dropdownPass !== "menu" && showText && displayed) {
        singleLineLabel(ctx, displayed, t.box, { ...el.font, align: "left" }, t.colour, zoom);
      }
      if (dropdownPass !== "control" && dropdownShowsMenu(el) && !editingText) {
        const menuItems = opts.length > 1 ? opts.slice(1) : ["Option 1", "Option 2"];
        const rowH = Math.max(30, h - 4);
        const my = y + h + 4;
        const mh = menuItems.length * rowH;
        ctx.save();
        ctx.shadowColor = "rgba(41, 56, 69, 0.10)";
        ctx.shadowBlur = 6 * zoom;
        ctx.shadowOffsetY = 2 * zoom;
        ctx.beginPath();
        ctx.roundRect(x, my, w, mh, 4);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.roundRect(x, my, w, mh, 4);
        ctx.strokeStyle = WF.line;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        menuItems.forEach((opt, i) => {
          const ry = my + i * rowH;
          if (i > 0) {
            ctx.beginPath();
            ctx.moveTo(x + 1, ry);
            ctx.lineTo(x + w - 1, ry);
            ctx.strokeStyle = WF.soft;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          singleLineLabel(
            ctx,
            opt,
            { x: x + 12, y: ry, w: Math.max(8, w - 24), h: rowH },
            { size: el.font.size, bold: false, align: "left" },
            WF.ink,
            zoom,
          );
        });
      }
      break;
    }

    case "checkbox": {
      const s = Math.round(el.font.size * 1.25);
      const bx = x + 1;
      const by = y + (h - s) / 2;
      const isChecked = st === "selected" || st === "disabled-selected";
      const isIndet = st === "indeterminate";
      const isDis = st === "disabled" || st === "disabled-selected";
      const col = isDis ? WF.disabledLine : (accent ?? "#4d5d6c");
      if (st === "focused") {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx - 2.5, by - 2.5, s + 5, s + 5, 5);
        ctx.strokeStyle = "rgba(41, 135, 215, 0.35)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.roundRect(bx, by, s, s, 3);
      if (isChecked || isIndet) {
        ctx.fillStyle = col;
        ctx.fill();
        ctx.beginPath();
        if (isIndet) {
          ctx.moveTo(bx + s * 0.25, by + s * 0.5);
          ctx.lineTo(bx + s * 0.75, by + s * 0.5);
        } else {
          ctx.moveTo(bx + s * 0.22, by + s * 0.52);
          ctx.lineTo(bx + s * 0.42, by + s * 0.73);
          ctx.lineTo(bx + s * 0.8, by + s * 0.28);
        }
        ctx.strokeStyle = isDis ? WF.disabledFill : "#ffffff";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
      } else {
        ctx.fillStyle = isDis ? WF.disabledFill : "#ffffff";
        ctx.fill();
        ctx.strokeStyle =
          st === "error"
            ? WF.error
            : st === "focused"
              ? WF.focus
              : isDis
                ? WF.disabledLine
                : (accent ?? WF.line);
        ctx.lineWidth = st === "error" || st === "focused" ? 1.8 : 1.5;
        ctx.stroke();
      }
      if (showText) singleLineLabel(ctx, el.text, t.box, { ...el.font, align: "left" }, t.colour, zoom);
      break;
    }

    case "radio": {
      const s = Math.round(el.font.size * 1.25);
      const r = s / 2;
      const cx = x + 1 + r;
      const cy = y + h / 2;
      const isChecked = st === "selected" || st === "disabled-selected";
      const isDis = st === "disabled" || st === "disabled-selected";
      const col = isDis ? WF.disabledLine : (accent ?? "#4d5d6c");
      if (st === "focused") {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(41, 135, 215, 0.35)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = isDis ? WF.disabledFill : "#ffffff";
      ctx.fill();
      ctx.strokeStyle =
        st === "error"
          ? WF.error
          : st === "focused"
            ? WF.focus
            : isChecked
              ? col
              : isDis
                ? WF.disabledLine
                : (accent ?? WF.line);
      ctx.lineWidth = st === "error" || st === "focused" ? 1.8 : 1.5;
      ctx.stroke();
      if (isChecked) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      }
      if (showText) singleLineLabel(ctx, el.text, t.box, { ...el.font, align: "left" }, t.colour, zoom);
      break;
    }

    case "switch": {
      const sw = w;
      const sh = h;
      const isOn = st === "on" || st === "disabled-on";
      const isDis = st === "disabled" || st === "disabled-on";
      ctx.beginPath();
      ctx.roundRect(x, y, sw, sh, sh / 2);
      ctx.fillStyle = isOn ? (isDis ? WF.mid : (accent ?? "#4d5d6c")) : isDis ? WF.disabledFill : WF.mid;
      ctx.fill();
      if (isDis && !isOn) {
        ctx.strokeStyle = WF.disabledLine;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const pad = Math.min(Math.max(2.5, sh * 0.12), sh / 2);
      const kr = Math.max(0, (sh - pad * 2) / 2);
      ctx.beginPath();
      ctx.arc(isOn ? x + sw - pad - kr : x + pad + kr, y + sh / 2, kr, 0, Math.PI * 2);
      ctx.fillStyle = isDis ? "#f1f5f9" : "#ffffff";
      ctx.fill();
      break;
    }

    case "slider": {
      const spec = WIRE_SLIDER_HEIGHTS[wireSizeOf(el)];
      const cy = y + h / 2;
      const r = spec.knob;
      const v = Math.max(0, Math.min(1, el.value));
      const trackX = x + r;
      const trackW = Math.max(4, w - r * 2);
      const kx = trackX + trackW * v;
      const col = accent ?? "#4d5d6c";
      // Remainder track
      ctx.beginPath();
      ctx.roundRect(trackX, cy - spec.track / 2, trackW, spec.track, spec.track / 2);
      ctx.fillStyle = "#cbd5e1";
      ctx.fill();
      // Filled track
      if (kx > trackX) {
        ctx.beginPath();
        ctx.roundRect(trackX, cy - spec.track / 2, kx - trackX, spec.track, spec.track / 2);
        ctx.fillStyle = col;
        ctx.fill();
      }
      // Knob
      ctx.beginPath();
      ctx.arc(kx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      break;
    }

    case "progress": {
      const v = Math.max(0, Math.min(1, el.value));
      const r = Math.min(h / 2, 8);
      const col = accent ?? "#4d5d6c";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = "#cbd5e1";
      ctx.fill();
      if (v > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.clip();
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w * v, h);
        ctx.restore();
      }
      break;
    }

    case "tabs":
    case "tabs-mobile":
    case "tabs-vertical": {
      const items = tabItemsOf(el);
      const col = accent ?? WF.ink;
      const editTabIdx =
        editing && editingPart && typeof editingPart === "object" && "tab" in editingPart
          ? editingPart.tab
          : -1;

      if (el.kind === "tabs-vertical") {
        const rowH = h / Math.max(1, items.length);
        // Subtle left rail line
        ctx.beginPath();
        ctx.moveTo(x + 1, y);
        ctx.lineTo(x + 1, y + h);
        ctx.strokeStyle = WF.mid;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        items.forEach((tab, idx) => {
          const ty = y + idx * rowH;
          const isSel = tab.state === "selected";
          const isDis = tab.state === "disabled";
          if (isSel) {
            ctx.fillStyle = col;
            ctx.fillRect(x, ty + 3, 3, Math.max(4, rowH - 6));
          }
          if (idx === editTabIdx) return;
          const txtCol = !tab.label ? WF.disabledText : isDis ? WF.disabledText : isSel ? col : WF.muted;
          const font: TextStyle = { ...el.font, bold: isSel || el.font.bold, align: "left" };
          const hasIc = !!tab.icon && hasIcon(tab.icon);
          const icSize = Math.min(18, Math.round(el.font.size * 1.15));
          if (hasIc) {
            const side = tab.iconSide ?? "left";
            if (side === "right") {
              singleLineLabel(
                ctx,
                tab.label || "Tab",
                { x: x + 12, y: ty, w: Math.max(8, w - 36 - icSize), h: rowH },
                font,
                txtCol,
                zoom,
              );
              drawWireIcon(
                ctx,
                tab.icon!,
                { x: x + w - icSize - 10, y: ty + (rowH - icSize) / 2, w: icSize, h: icSize },
                txtCol,
              );
            } else {
              drawWireIcon(
                ctx,
                tab.icon!,
                { x: x + 12, y: ty + (rowH - icSize) / 2, w: icSize, h: icSize },
                txtCol,
              );
              singleLineLabel(
                ctx,
                tab.label || "Tab",
                { x: x + 18 + icSize, y: ty, w: Math.max(8, w - 26 - icSize), h: rowH },
                font,
                txtCol,
                zoom,
              );
            }
          } else {
            singleLineLabel(
              ctx,
              tab.label || "Tab",
              { x: x + 12, y: ty, w: Math.max(8, w - 20), h: rowH },
              font,
              txtCol,
              zoom,
            );
          }
        });
      } else {
        const tabW = w / Math.max(1, items.length);
        // Bottom baseline
        ctx.beginPath();
        ctx.moveTo(x, y + h - 0.5);
        ctx.lineTo(x + w, y + h - 0.5);
        ctx.strokeStyle = WF.mid;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        items.forEach((tab, idx) => {
          const tx = x + idx * tabW;
          const isSel = tab.state === "selected";
          const isDis = tab.state === "disabled";
          if (isSel) {
            ctx.fillStyle = col;
            ctx.fillRect(tx + 6, y + h - 3, Math.max(8, tabW - 12), 3);
          }
          if (idx === editTabIdx) return;
          const txtCol = !tab.label ? WF.disabledText : isDis ? WF.disabledText : isSel ? col : WF.muted;
          const font: TextStyle = { ...el.font, bold: isSel || el.font.bold, align: "center" };
          const hasIc = !!tab.icon && hasIcon(tab.icon);
          const side: WireIconSide = tab.iconSide ?? (el.kind === "tabs-mobile" ? "top" : "left");
          const icSize = Math.min(18, Math.round(el.font.size * 1.35));
          if (hasIc && side === "top") {
            const iy = y + Math.max(4, h * 0.14);
            drawWireIcon(
              ctx,
              tab.icon!,
              { x: tx + (tabW - icSize) / 2, y: iy, w: icSize, h: icSize },
              txtCol,
            );
            singleLineLabel(
              ctx,
              tab.label || "Tab",
              {
                x: tx + 4,
                y: iy + icSize + 2,
                w: Math.max(8, tabW - 8),
                h: Math.max(12, h - (iy - y) - icSize - 5),
              },
              font,
              txtCol,
              zoom,
            );
          } else if (hasIc) {
            const gap = 5;
            const tw = Math.min(
              Math.max(8, tabW - icSize - gap - 12),
              Math.ceil(textWidth(tab.label || "Tab", font)),
            );
            const total = tw + icSize + gap;
            const startX = tx + (tabW - total) / 2;
            const iy = y + (h - icSize) / 2;
            if (side === "right") {
              singleLineLabel(
                ctx,
                tab.label || "Tab",
                { x: startX, y, w: tw, h },
                { ...font, align: "left" },
                txtCol,
                zoom,
              );
              drawWireIcon(ctx, tab.icon!, { x: startX + tw + gap, y: iy, w: icSize, h: icSize }, txtCol);
            } else {
              drawWireIcon(ctx, tab.icon!, { x: startX, y: iy, w: icSize, h: icSize }, txtCol);
              singleLineLabel(
                ctx,
                tab.label || "Tab",
                { x: startX + icSize + gap, y, w: tw, h },
                { ...font, align: "left" },
                txtCol,
                zoom,
              );
            }
          } else {
            singleLineLabel(
              ctx,
              tab.label || "Tab",
              { x: tx + 4, y, w: Math.max(8, tabW - 8), h },
              font,
              txtCol,
              zoom,
            );
          }
        });
      }
      break;
    }

    case "table": {
      const rows = tableRowsOf(el);
      const rCount = rows.length;
      const cCount = rows[0]?.length ?? 2;
      const colW = w / cCount;
      const rowH = h / rCount;
      const style = wireTableStyleOf(el);
      const hdrCol = accent ?? "#e2e8f0";
      const darkHdr = accent ?? "#4d5d6c";
      const editCell =
        editing && editingPart && typeof editingPart === "object" && "cell" in editingPart
          ? editingPart.cell
          : null;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.clip();

      for (let r = 0; r < rCount; r++) {
        const ry = y + r * rowH;
        // Row default background based on tableStyle
        let rowBg: string | null = null;
        let rowDefaultText = WF.ink;
        if (r === 0) {
          if (style === "plain-header") {
            rowBg = tinted ? hexToRgba(hdrCol, 0.18) : "#e5eaef";
          } else if (style === "contrasting-header") {
            rowBg = darkHdr;
            rowDefaultText = isDark(darkHdr) ? "#ffffff" : WF.ink;
          } else if (style === "filled-without-header") {
            rowBg = darkHdr;
            rowDefaultText = isDark(darkHdr) ? "#ffffff" : WF.ink;
          }
        } else if (style === "alternating-rows" && r % 2 === 1) {
          rowBg = "#f1f5f9";
        }
        if (rowBg) {
          ctx.fillStyle = rowBg;
          ctx.fillRect(x, ry, w, rowH);
        }

        for (let c = 0; c < cCount; c++) {
          const cell = rows[r]?.[c] ?? { text: "" };
          const cx = x + c * colW;
          let txtCol = rowDefaultText;
          if (cell.color) {
            if (cell.fillStyle === "fill") {
              ctx.fillStyle = cell.color;
              ctx.fillRect(cx, ry, colW, rowH);
              txtCol = isDark(cell.color) ? "#ffffff" : WF.ink;
            } else {
              ctx.fillStyle = hexToRgba(cell.color, 0.14);
              ctx.fillRect(cx, ry, colW, rowH);
            }
          }
          if (editCell && editCell.row === r && editCell.col === c) continue;
          const font: TextStyle = {
            size: el.font.size,
            bold: cell.bold ?? (r === 0 && style !== "without-header"),
            align: cell.align ?? "left",
          };
          const iconPad = cell.icon && hasIcon(cell.icon) ? 20 : 0;
          if (cell.icon && hasIcon(cell.icon)) {
            const isz = Math.min(16, el.font.size + 2);
            drawWireIcon(ctx, cell.icon, { x: cx + 8, y: ry + (rowH - isz) / 2, w: isz, h: isz }, txtCol);
          }
          if (cell.text) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(cx + 8 + iconPad, ry + 4, Math.max(0, colW - 16 - iconPad), Math.max(0, rowH - 8));
            ctx.clip();
            label(
              ctx,
              cell.text,
              {
                x: cx + 8 + iconPad,
                y: ry + 4,
                w: Math.max(4, colW - 16 - iconPad),
                h: Math.max(4, rowH - 8),
              },
              font,
              txtCol,
              zoom,
              cell.text.includes("\n") ? "top" : "middle",
            );
            ctx.restore();
          }
        }
      }

      // Grid lines
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      for (let r = 1; r < rCount; r++) {
        ctx.beginPath();
        ctx.moveTo(x, y + r * rowH);
        ctx.lineTo(x + w, y + r * rowH);
        ctx.stroke();
      }
      for (let c = 1; c < cCount; c++) {
        ctx.beginPath();
        ctx.moveTo(x + c * colW, y);
        ctx.lineTo(x + c * colW, y + h);
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.25;
      ctx.stroke();
      break;
    }

    case "avatar":
    case "image":
    case "circle":
    case "video": {
      const shape = wireShapeOf(el);
      const fillSt = wireFillStyleOf(el);
      const isWhiteCol = !!accent && accent.toLowerCase() === "#ffffff";
      const baseCol = accent ?? "#e2e8f0";
      const strokeCol = isWhiteCol ? WF.line : (accent ?? "#94a3b8");

      ctx.save();
      ctx.beginPath();
      if (shape === "circle") {
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else if (shape === "pill") {
        ctx.roundRect(x, y, w, h, Math.min(w, h) / 2);
      } else {
        ctx.roundRect(x, y, w, h, el.kind === "video" ? 2 : 6);
      }

      if (fillSt === "fill") {
        ctx.fillStyle = tinted ? (el.kind === "video" ? hexToRgba(baseCol, 0.22) : baseCol) : "#e2e8f0";
        ctx.fill();
      } else if (fillSt === "outline" || fillSt === "dash") {
        ctx.fillStyle = el.kind === "video" ? (tinted ? hexToRgba(baseCol, 0.14) : "#e9eef2") : "#ffffff";
        ctx.fill();
        if (fillSt === "dash") ctx.setLineDash([6, 4]);
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();

      // Icon (scales proportionally with component)
      const iconName = el.icon;
      const iconCol =
        fillSt === "fill" && tinted && !isWhiteCol && el.kind !== "video" && isDark(baseCol)
          ? "#ffffff"
          : tinted && !isWhiteCol
            ? baseCol
            : "#94a3b8";
      if (iconName && hasIcon(iconName)) {
        const isz = Math.max(14, Math.min(w, h) * 0.44);
        drawWireIcon(ctx, iconName, { x: x + (w - isz) / 2, y: y + (h - isz) / 2, w: isz, h: isz }, iconCol);
      } else if (el.kind === "video" && el.icon === undefined) {
        // Default Whimsical Video play circle + triangle
        const r = Math.max(16, Math.min(36, Math.min(w, h) * 0.16));
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = tinted && !isWhiteCol ? baseCol : "#9eaab6";
        ctx.fill();
        const tr = r * 0.44;
        ctx.beginPath();
        ctx.moveTo(cx - tr * 0.55, cy - tr * 0.85);
        ctx.lineTo(cx + tr * 0.95, cy);
        ctx.lineTo(cx - tr * 0.55, cy + tr * 0.85);
        ctx.closePath();
        ctx.fillStyle = "#eef2f6";
        ctx.fill();
        ctx.restore();
      } else if (el.kind === "avatar" && el.text.trim()) {
        // Legacy initials support when no icon is set
        const initials = Array.from(el.text.trim()).slice(0, 2).join("").toUpperCase();
        singleLineLabel(
          ctx,
          initials,
          { x, y, w, h },
          { size: Math.max(12, Math.round(Math.min(w, h) * 0.36)), bold: true, align: "center" },
          iconCol,
          zoom,
        );
      }
      break;
    }

    case "line": {
      const { p1, p2 } = lineEndpointsOf(el);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = accent ?? "#94a3b8";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      if (el.style.strokeStyle === "dashed") ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case "annotation": {
      const fillSt = wireFillStyleOf(el);
      const col = accent ?? "#9333ea";
      const bg = fillSt === "fill" ? col : hexToRgba(col, 0.14);
      const txtCol = fillSt === "fill" && isDark(col) ? "#ffffff" : WF.ink;

      // Arrow automatically exits from the side or corner facing its tip and never crosses the box
      const tip = annotationArrowTip(el);
      const startPt = annotationArrowStart(el, tip);
      if (startPt) {
        const dx = tip.x - startPt.x;
        const dy = tip.y - startPt.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 2) {
          const ang = Math.atan2(dy, dx);
          ctx.save();
          ctx.strokeStyle = col;
          ctx.fillStyle = col;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(startPt.x, startPt.y);
          ctx.lineTo(tip.x - Math.cos(ang) * 6, tip.y - Math.sin(ang) * 6);
          ctx.stroke();
          // Arrowhead
          const headLen = 9;
          ctx.beginPath();
          ctx.moveTo(tip.x, tip.y);
          ctx.lineTo(tip.x - headLen * Math.cos(ang - 0.45), tip.y - headLen * Math.sin(ang - 0.45));
          ctx.lineTo(tip.x - headLen * Math.cos(ang + 0.45), tip.y - headLen * Math.sin(ang + 0.45));
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // Note card (Whimsical-style rounded square, ~48px default)
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fillStyle = bg;
      ctx.fill();
      if (fillSt === "outline") {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      const hasBody = !!el.text.trim();
      const hasIconBadge = !!(el.icon && hasIcon(el.icon));
      if (el.showNumber && !hasBody && !hasIconBadge) {
        // Centered bold number badge when the annotation is compact with no text
        const numStr = String(el.annotationNumber ?? 1);
        singleLineLabel(
          ctx,
          numStr,
          { x, y, w, h },
          { size: Math.max(18, el.font.size + 4), bold: true, align: "center" },
          fillSt === "fill" && isDark(col) ? "#ffffff" : WF.ink,
          zoom,
        );
      } else {
        let curX = x + 12;
        if (el.showNumber) {
          const numStr = String(el.annotationNumber ?? 1);
          singleLineLabel(
            ctx,
            numStr,
            { x: curX, y: y + 10, w: 20, h: 20 },
            { size: el.font.size, bold: true, align: "left" },
            fillSt === "fill" && isDark(col) ? "#ffffff" : WF.ink,
            zoom,
          );
          curX += 20;
        }
        if (hasIconBadge) {
          const isz = Math.min(18, el.font.size + 2);
          drawWireIcon(ctx, el.icon!, { x: curX, y: y + 11, w: isz, h: isz }, txtCol);
          curX += isz + 6;
        }
        if (showText && el.text) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(curX, y + 8, Math.max(0, x + w - curX - 10), Math.max(0, h - 16));
          ctx.clip();
          label(
            ctx,
            el.text,
            { x: curX, y: y + 10, w: Math.max(8, x + w - curX - 10), h: Math.max(8, h - 20) },
            el.font,
            txtCol,
            zoom,
            "top",
          );
          ctx.restore();
        }
      }
      if (el.showAuthor !== false) {
        const ay = y + h + 6;
        ctx.beginPath();
        ctx.arc(x + 8, ay + 8, 7, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(col, 0.25);
        ctx.fill();
        singleLineLabel(
          ctx,
          (el.authorName || "A")[0]!.toUpperCase(),
          { x: x + 1, y: ay + 1, w: 14, h: 14 },
          { size: 9, bold: true, align: "center" },
          col,
          zoom,
        );
        singleLineLabel(
          ctx,
          el.authorName || "Anthony",
          { x: x + 20, y: ay, w: Math.max(60, w - 20), h: 16 },
          { size: 11, bold: false, align: "left" },
          WF.muted,
          zoom,
        );
      }
      break;
    }

    case "cross": {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + h);
      ctx.strokeStyle = accent ?? "#e5484d";
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
      break;
    }

    case "lorem": {
      const col = accent ?? "#293744";
      const { lines, lineHeight } = generateLoremLayout(w, h, el.font, el.seed ?? 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.font = fontCss(el.font);
      ctx.fillStyle = col;
      // Alphabetic baseline placed so the glyph band sits like Whimsical's inside each line box.
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = el.font.align;
      const ax =
        el.font.align === "center"
          ? x + w / 2
          : el.font.align === "right"
            ? x + w - LOREM_PAD_X
            : x + LOREM_PAD_X;
      const baselineInLine = Math.round(lineHeight / 2 + el.font.size * 0.36) + 2;
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i]!;
        if (!ln) continue;
        const top = y + LOREM_PAD_TOP + i * lineHeight;
        if (top + lineHeight > y + h + 0.01) break;
        ctx.fillText(ln, ax, top + baselineInLine);
      }
      ctx.restore();
      break;
    }

    case "block": {
      const col = accent ?? "#4d5d6c";
      const { lines, lineHeight } = generateLoremLayout(w, h, el.font, el.seed ?? 1);
      const barH = blockBarHeight(el.font);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = col;
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i]!;
        if (!ln) continue;
        const top = y + LOREM_PAD_TOP + i * lineHeight;
        if (top + lineHeight > y + h + 0.01) break;
        const ly = Math.round(top + (lineHeight - barH) / 2 + 2.5);
        const words = blockLineWords(ln, Math.max(8, w - LOREM_PAD_X * 2), el.font);
        for (const word of words) {
          const bx = x + LOREM_PAD_X + word.x;
          if (el.font.italic) {
            ctx.save();
            ctx.translate(bx + word.w / 2, ly + barH / 2);
            ctx.transform(1, 0, -0.22, 1, 0, 0);
            ctx.fillRect(-word.w / 2, -barH / 2, word.w, barH);
            ctx.restore();
          } else {
            ctx.fillRect(bx, ly, word.w, barH);
          }
        }
      }
      ctx.restore();
      break;
    }

    case "overlay": {
      const col = accent ?? "#4d5d6c";
      ctx.save();
      ctx.fillStyle = hexToRgba(col, 0.56);
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      break;
    }

    case "tooltip": {
      const col = accent ?? "#4d5d6c";
      const side = tooltipArrowSideOf(el);
      const b = tooltipBubbleRect(el);
      const tip = tooltipArrowTip(el);
      const spec = WIRE_TOOLTIP_SIZES[wireSizeOf(el)];
      const halfBase = Math.max(4, spec.arrow * 0.85);
      const txtCol = isDark(col) ? "#ffffff" : WF.ink;

      ctx.save();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();

      // Triangular pointer on the chosen edge
      ctx.beginPath();
      if (side === "bottom") {
        ctx.moveTo(tip.x - halfBase, b.y + b.h - 0.5);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(tip.x + halfBase, b.y + b.h - 0.5);
      } else if (side === "top") {
        ctx.moveTo(tip.x - halfBase, b.y + 0.5);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(tip.x + halfBase, b.y + 0.5);
      } else if (side === "left") {
        ctx.moveTo(b.x + 0.5, tip.y - halfBase);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(b.x + 0.5, tip.y + halfBase);
      } else {
        ctx.moveTo(b.x + b.w - 0.5, tip.y - halfBase);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(b.x + b.w - 0.5, tip.y + halfBase);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (showText && el.text) {
        label(
          ctx,
          el.text,
          { x: b.x + 6, y: b.y + 4, w: Math.max(8, b.w - 12), h: Math.max(8, b.h - 8) },
          { ...el.font, size: spec.font },
          txtCol,
          zoom,
          "middle",
        );
      }
      break;
    }

    case "stars": {
      const col = accent ?? "#4d5d6c";
      const emptyCol = tinted ? hexToRgba(col, 0.25) : "#cfd7df";
      const rating = starsRatingOf(el);
      const spec = WIRE_STARS_SIZES[wireSizeOf(el)];
      // Stars are drawn from their size preset; if the stored box differs (e.g. drag-created),
      // scale the row so it stays inside the stored bounds used by hit-testing and export.
      const naturalW = spec.star * 5 + spec.gap * 4;
      const k = Math.min(1, w / naturalW, h / spec.star);
      const starSz = spec.star * k;
      const gap = spec.gap * k;
      ctx.save();
      for (let i = 0; i < 5; i++) {
        const cx = x + i * (starSz + gap) + starSz / 2;
        const cy = y + h / 2 + starSz / 16;
        const outerR = starSz * 0.53;
        const innerR = outerR * 0.6;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? outerR : innerR;
          const ang = -Math.PI / 2 + (k * Math.PI) / 5;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = i < rating ? col : emptyCol;
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case "map": {
      drawWireMap(ctx, x, y, w, h);
      break;
    }

    case "tag": {
      // Whimsical's default tag fill is a lighter slate than buttons and tooltips.
      const col = accent ?? "#798897";
      const fillSt = wireFillStyleOf(el);
      const spec = WIRE_TAG_SIZES[wireSizeOf(el)];
      const r = h / 2;
      const hasIc = !!el.icon && hasIcon(el.icon);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      if (fillSt === "outline") {
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = col;
        ctx.fill();
      }
      ctx.restore();

      const txtCol = fillSt === "outline" ? col : isDark(col) ? "#ffffff" : WF.ink;
      let textX = x + spec.padX;
      let textW = Math.max(8, w - spec.padX * 2);
      if (hasIc) {
        drawWireIcon(
          ctx,
          el.icon!,
          { x: x + spec.padX, y: y + (h - spec.icon) / 2, w: spec.icon, h: spec.icon },
          txtCol,
        );
        textX += spec.icon + 6;
        textW = Math.max(8, textW - spec.icon - 6);
      }
      if (showText && el.text) {
        // Whimsical lets the tag label use the side padding before truncating ("Tag" at 18 px is
        // slightly wider than the 47 px pill minus 2 x 11 px), so only ellipsize past the pill itself.
        const labelW = Math.max(textW, w - 4 - (hasIc ? spec.icon + 6 : 0));
        singleLineLabel(
          ctx,
          el.text,
          { x: hasIc ? textX : textX + textW / 2 - labelW / 2, y, w: labelW, h },
          { ...el.font, size: spec.font, align: hasIc ? "left" : "center" },
          txtCol,
          zoom,
        );
      }
      break;
    }
  }
  ctx.setLineDash([]);
}

function statusIcons(ctx: CanvasRenderingContext2D, right: number, cy: number, colour: string) {
  ctx.fillStyle = colour;
  // signal bars
  for (let i = 0; i < 4; i++) {
    const bh = 3 + i * 2;
    ctx.fillRect(right - 46 + i * 4, cy + 4 - bh, 2.5, bh);
  }
  // battery
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(right - 24, cy - 5, 20, 10, 3);
  ctx.stroke();
  ctx.fillRect(right - 22, cy - 3, 14, 6);
}

export function drawFrame(ctx: CanvasRenderingContext2D, el: FrameElement, zoom: number, editing: boolean) {
  const { x, y, w, h } = el;
  const dev: DeviceKind = el.device === "phone" ? "iphone" : el.device === "desktop" ? "window" : el.device;
  const r = DEVICE_RADIUS[dev];
  const shadow = () => {
    if (zoom * w <= 40) return;
    ctx.save();
    ctx.shadowColor = "rgba(41, 56, 69, 0.10)";
    ctx.shadowBlur = 14 * zoom;
    ctx.shadowOffsetY = 3 * zoom;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  };
  shadow();
  if (dev === "window") {
    // Window: white body, slightly rounded, very subtle shadow, no strong outer border,
    // ~36px top bar #9FADBA with three darker #8F9EAC dots on the left
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = BEZEL;
    ctx.fillRect(x, y, w, 36);
    ctx.restore();
    if (zoom * w > 60) {
      ctx.fillStyle = BEZEL_DOT;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + 20 + i * 18, y + 18, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (dev === "plain") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#dfe5eb";
    ctx.stroke();
  } else {
    // devices: thick #9FADBA bezel (~20px on iPhone), white screen
    const bezel = dev === "watch" ? 16 : dev === "tablet" ? 24 : 20;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = BEZEL;
    ctx.fill();
    const sx = x + bezel,
      sy = y + bezel,
      sw = w - bezel * 2,
      sh = h - bezel * 2;
    const sr = Math.max(2, r - bezel * 0.7);
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, sr);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    if (zoom * w > 60 && dev !== "watch") {
      ctx.font = "600 14px " + FONT_FAMILY;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = WF.ink;
      ctx.fillText("9:41", sx + 24, sy + 22);
      statusIcons(ctx, sx + sw - 16, sy + 22, WF.ink);
      if (dev === "iphone" || dev === "iphone-duo") {
        // dynamic island
        ctx.fillStyle = BEZEL;
        ctx.beginPath();
        ctx.roundRect(sx + sw / 2 - 46, sy + 10, 92, 26, 13);
        ctx.fill();
      } else if (dev === "android") {
        ctx.fillStyle = BEZEL;
        ctx.beginPath();
        ctx.arc(sx + sw / 2, sy + 16, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (dev !== "android") {
        ctx.beginPath();
        ctx.roundRect(sx + sw / 2 - 60, sy + sh - 16, 120, 5, 2.5);
        ctx.fillStyle = WF.ink;
        ctx.fill();
      }
    }
  }
  if (editing || zoom * w < 60) return;
  ctx.fillStyle = WF.title;
  ctx.font = "600 " + FRAME_TITLE.size + "px " + FONT_FAMILY;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(el.text || DEVICE_LABELS[el.device], x + 2, y - FRAME_TITLE.height / 2, w);
}
