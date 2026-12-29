/**
 * Wireframe mode (spec §1.8): device frames and low-fidelity components.
 * Greyscale on purpose, so a wireframe reads as a sketch of structure, not a visual design.
 * The look is this app's own; the element set and keys follow Whimsical's wireframes.
 */
import { drawIcon, hasIcon } from "./icons";
import { newId } from "./ids";
import { defaultStyle } from "./style";
import { FONT_FAMILY, LINE_HEIGHT, fontCss, textWidth, wrapText } from "./text";
import type {
  BoardElement,
  DeviceKind,
  FrameElement,
  Rect,
  TextStyle,
  WireAvatarShape,
  WireButtonVariant,
  WireElement,
  WireKind,
  WireSize,
  WireState,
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
export const FRAME_TITLE = { size: 13, height: 24 };

export const WIRE_SIZES: Record<WireKind, { w: number; h: number }> = {
  button: { w: 88, h: 40 },
  input: { w: 192, h: 40 },
  checkbox: { w: 102, h: 32 },
  radio: { w: 132, h: 24 },
  switch: { w: 132, h: 24 },
  avatar: { w: 48, h: 48 },
  image: { w: 240, h: 160 },
  line: { w: 240, h: 12 },
  annotation: { w: 28, h: 28 },
  link: { w: 64, h: 24 },
  cross: { w: 168, h: 96 },
  dropdown: { w: 200, h: 40 },
  tabs: { w: 336, h: 40 },
  "tabs-mobile": { w: 392, h: 56 },
  "tabs-vertical": { w: 168, h: 160 },
  textarea: { w: 240, h: 96 },
  slider: { w: 200, h: 24 },
  progress: { w: 200, h: 12 },
  table: { w: 360, h: 160 },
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

export const WIRE_AVATAR_SIZES: Record<WireSize, number> = {
  xs: 24,
  s: 32,
  m: 48,
  l: 64,
  xl: 80,
  xxl: 96,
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
  input: "Placeholder",
  checkbox: "Checkbox",
  radio: "Radio button",
  switch: "Switch",
  link: "Link",
  dropdown: "Select",
  tabs: "Tab 1, Tab 2, Tab 3",
  "tabs-mobile": "Home, Search, Alerts, Profile",
  "tabs-vertical": "Overview, Details, Activity, Settings",
  textarea: "Write something…",
  table: "Name, Role, Status",
  annotation: "1",
  avatar: "",
};

/** Components whose label can be edited (↩ or double-click). */
export function wireHasLabel(kind: WireKind): boolean {
  return kind in DEFAULT_TEXT;
}

export const isWireTool = (t: string) => t.startsWith("wire:");
export const isFrameTool = (t: string) => t.startsWith("frame:");
export const wireKindOf = (t: string) => t.slice(5) as WireKind;
export const deviceOf = (t: string) => t.slice(6) as DeviceKind;

export function buttonVariant(el: WireElement): WireButtonVariant {
  return el.variant === "outline" || el.variant === "text" ? el.variant : "solid";
}

export function wireStateOf(el: WireElement): WireState {
  if (el.disabled) return "disabled";
  return el.state ?? "normal";
}

export function isWireDisabled(el: WireElement): boolean {
  return !!el.disabled || el.state === "disabled";
}

export function wireSizeOf(el: WireElement): WireSize {
  // Unknown presets (hand-edited or future files) fall back to M so drawing never throws.
  return el.size && el.size in WIRE_BUTTON_SIZES ? el.size : "m";
}

export function avatarShapeOf(el: WireElement): WireAvatarShape {
  return el.avatarShape === "square" ? "square" : "circle";
}

export const cells = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export function tabNamesOf(el: WireElement): string[] {
  const list = cells(el.text);
  return list.length ? list : ["Tab 1"];
}

export function activeTabOf(el: WireElement): number {
  const names = tabNamesOf(el);
  const raw = el.activeTab ?? 0;
  return Math.max(0, Math.min(names.length - 1, raw));
}

export function tabIconAt(el: WireElement, idx: number): string {
  const custom = el.tabIcons?.[idx];
  if (custom && hasIcon(custom)) return custom;
  return DEFAULT_MOBILE_TAB_ICONS[idx % DEFAULT_MOBILE_TAB_ICONS.length]!;
}

export function buttonSizePatch(el: WireElement, size: WireSize): Partial<WireElement> {
  const spec = WIRE_BUTTON_SIZES[size];
  const font: TextStyle = { ...el.font, size: spec.font };
  const pad = el.icon ? 52 : 32;
  const needed = Math.ceil(textWidth(el.text || " ", font)) + pad;
  return {
    size,
    h: spec.h,
    w: Math.max(spec.minW, needed),
    font,
  };
}

/** Width a button needs once it shows an icon, without shrinking a wider user-set width. */
export function buttonIconPatch(el: WireElement, icon: string | undefined): Partial<WireElement> {
  if (!icon) return { icon: undefined };
  const needed = Math.ceil(textWidth(el.text || " ", el.font)) + 52;
  return { icon, w: Math.max(el.w, needed) };
}

/**
 * Painted extent of a wireframe component. An open dropdown draws its menu below the control,
 * so exports, thumbnails and viewport culling must include that menu. Selection and resize keep
 * using the control rectangle.
 */
export function wireVisualRect(el: BoardElement): Rect {
  if (el.type !== "wire" || el.kind !== "dropdown" || !el.open || el.disabled || el.state === "disabled")
    return { x: el.x, y: el.y, w: el.w, h: el.h };
  const opts = cells(el.options || "Option 1, Option 2, Option 3");
  const menuH = opts.length * 30 + 8;
  return { x: el.x, y: el.y, w: el.w, h: el.h + 4 + menuH };
}

export function avatarSizePatch(size: WireSize): Partial<WireElement> {
  const s = WIRE_AVATAR_SIZES[size];
  return { size, w: s, h: s };
}

export function addTabPatch(el: WireElement): Partial<WireElement> {
  const names = tabNamesOf(el);
  if (names.length >= 6) return {};
  const nextNames = [...names, `Tab ${names.length + 1}`];
  // Keep the tab that is currently highlighted, even when a stored activeTab was past the last label.
  const patch: Partial<WireElement> = { text: nextNames.join(", "), activeTab: activeTabOf(el) };
  if (el.kind === "tabs-mobile") {
    const icons = names.map((_, i) => tabIconAt(el, i));
    icons.push(DEFAULT_MOBILE_TAB_ICONS[names.length % DEFAULT_MOBILE_TAB_ICONS.length]!);
    patch.tabIcons = icons;
  } else if (el.kind === "tabs-vertical") {
    const rowH = Math.max(36, Math.round(el.h / Math.max(1, names.length)));
    patch.h = rowH * nextNames.length;
  }
  return patch;
}

export function removeTabPatch(el: WireElement): Partial<WireElement> {
  const names = tabNamesOf(el);
  if (names.length <= 2) return {};
  const nextNames = names.slice(0, -1);
  const patch: Partial<WireElement> = {
    text: nextNames.join(", "),
    activeTab: Math.min(activeTabOf(el), nextNames.length - 1),
  };
  if (el.kind === "tabs-mobile" && el.tabIcons) {
    patch.tabIcons = el.tabIcons.slice(0, nextNames.length);
  } else if (el.kind === "tabs-vertical") {
    const rowH = Math.max(36, Math.round(el.h / names.length));
    patch.h = Math.max(80, rowH * nextNames.length);
  }
  return patch;
}

export function tableColsPatch(el: WireElement, delta: 1 | -1): Partial<WireElement> {
  const names = cells(el.text);
  const cur = names.length ? names : ["Col 1"];
  if (delta === 1) {
    if (cur.length >= 6) return {};
    return { text: [...cur, `Col ${cur.length + 1}`].join(", ") };
  }
  if (cur.length <= 1) return {};
  return { text: cur.slice(0, -1).join(", ") };
}

export function tableRowsPatch(el: WireElement, delta: 1 | -1): Partial<WireElement> {
  const rowH = 36;
  const rows = Math.max(2, Math.floor(el.h / rowH));
  const next = Math.max(2, Math.min(10, rows + delta));
  return { h: next * rowH + 16 };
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
  if (kind === "annotation") return { size: 13, bold: true, align: "center" };
  if (kind === "tabs-mobile") return { size: 11, bold: false, align: "center" };
  if (kind === "avatar") return { size: 14, bold: true, align: "center" };
  return { size: 14, bold: false, align: "left" };
}

export function makeWire(kind: WireKind, r: Rect, extra: Partial<WireElement> = {}): WireElement {
  const defaults: Partial<WireElement> = {};
  if (kind === "tabs" || kind === "tabs-mobile" || kind === "tabs-vertical") {
    defaults.activeTab = 0;
  }
  if (kind === "tabs-mobile") {
    defaults.showIcons = true;
    defaults.tabIcons = [...DEFAULT_MOBILE_TAB_ICONS.slice(0, 4)];
  }
  if (kind === "button") {
    defaults.variant = "solid";
    defaults.size = "m";
  }
  return {
    ...baseOf(r),
    type: "wire",
    kind,
    text: DEFAULT_TEXT[kind] ?? "",
    font: wireFont(kind),
    // checkboxes start empty (white box), as in Whimsical
    checked: kind !== "button" ? kind === "radio" || kind === "switch" : true,
    value: kind === "progress" ? 0.6 : 0.4,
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
 * Width a component needs for its label: links, checkboxes, radios and switches hug their text;
 * buttons only grow. Returns null when the width stays.
 */
export function fitWidth(el: WireElement, text: string, font: TextStyle = el.font): number | null {
  const tw = Math.ceil(textWidth(text || " ", font));
  switch (el.kind) {
    case "link":
      return Math.max(24, tw + 2);
    case "checkbox":
    case "radio":
      return 26 + tw + 2;
    case "switch":
      return 44 + tw + 2;
    case "button": {
      const pad = el.icon ? 52 : 32;
      return tw + pad > el.w ? tw + pad : null;
    }
    default:
      return null;
  }
}

/** Lines are a 12 px tall (or wide) hit box with the stroke through the middle. */
export const isVerticalLine = (el: WireElement) => el.kind === "line" && el.h > el.w;

/** Where a component's label sits (world), and how it is aligned. */
export function wireTextBox(el: WireElement): { box: Rect; valign: "top" | "middle"; colour: string } {
  const { x, y, w, h } = el;
  const dis = isWireDisabled(el);
  const tinted = !!el.style.stroke && el.style.stroke.toLowerCase() !== WF.line.toLowerCase();
  const accent = tinted ? el.style.stroke : null;
  switch (el.kind) {
    case "button": {
      const v = buttonVariant(el);
      const colour = dis ? WF.disabledText : v === "solid" ? "#ffffff" : (accent ?? WF.ink);
      return {
        box: { x: x + 8, y, w: w - 16, h },
        valign: "middle",
        colour,
      };
    }
    case "input": {
      const leftPad = el.icon ? 36 : 12;
      return {
        box: { x: x + leftPad, y, w: Math.max(20, w - leftPad - 12), h },
        valign: "middle",
        colour: dis ? WF.disabledText : WF.muted,
      };
    }
    case "dropdown":
      return {
        box: { x: x + 12, y, w: w - 40, h },
        valign: "middle",
        colour: dis ? WF.disabledText : WF.ink,
      };
    case "checkbox":
    case "radio":
      return {
        box: { x: x + 26, y, w: w - 26, h },
        valign: "middle",
        colour: dis ? WF.disabledText : WF.ink,
      };
    case "switch":
      return {
        box: { x: x + 44, y, w: w - 44, h },
        valign: "middle",
        colour: dis ? WF.disabledText : WF.ink,
      };
    case "link":
      return {
        box: { x, y, w, h },
        valign: "middle",
        colour: dis ? WF.disabledText : (accent ?? WF.link),
      };
    case "annotation":
      return { box: { x, y, w, h }, valign: "middle", colour: "#ffffff" };
    case "textarea":
      return {
        box: { x: x + 12, y: y + 10, w: w - 24, h: h - 20 },
        valign: "top",
        colour: dis ? WF.disabledText : WF.muted,
      };
    case "tabs":
    case "tabs-mobile":
    case "tabs-vertical":
      return { box: { x: x + 4, y, w: w - 8, h }, valign: "middle", colour: WF.ink };
    case "table":
      return { box: { x: x + 12, y, w: w - 24, h: Math.min(h, 36) }, valign: "middle", colour: WF.ink };
    default:
      return { box: { x, y, w, h }, valign: "middle", colour: WF.ink };
  }
}

/** One line, truncated with an ellipsis, so narrow tabs never stack letters vertically. */
function ellipsize(text: string, maxWidth: number, f: TextStyle): string {
  if (textWidth(text, f) <= maxWidth) return text;
  const ell = "…";
  const chars = Array.from(text);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (textWidth(chars.slice(0, mid).join("") + ell, f) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo <= 0 ? ell : chars.slice(0, lo).join("").trimEnd() + ell;
}

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: Rect,
  f: TextStyle,
  colour: string,
  zoom: number,
  valign: "top" | "middle",
  singleLine = false,
) {
  if (f.size * zoom < 4 || !text) return;
  const lines = singleLine ? [ellipsize(text, Math.max(4, box.w), f)] : wrapText(text, Math.max(4, box.w), f);
  const lh = f.size * LINE_HEIGHT;
  let y = valign === "middle" ? box.y + (box.h - lines.length * lh) / 2 : box.y;
  ctx.font = fontCss(f);
  ctx.fillStyle = colour;
  ctx.textBaseline = "middle";
  ctx.textAlign = f.align;
  const tx = f.align === "left" ? box.x : f.align === "right" ? box.x + box.w : box.x + box.w / 2;
  for (const l of lines) {
    ctx.fillText(l, tx, y + lh / 2, box.w);
    y += lh;
  }
}

function safeDrawIcon(
  ctx: CanvasRenderingContext2D,
  name: string | undefined,
  r: Rect,
  colour: string,
  variant: "outline" | "colour" | "filled" = "outline",
) {
  if (!name || !hasIcon(name) || typeof Path2D === "undefined") return;
  drawIcon(ctx, name, r, colour, variant);
}

export function drawWire(ctx: CanvasRenderingContext2D, el: WireElement, zoom: number, editing: boolean) {
  const { x, y, w, h } = el;
  const lw = 1.5;
  ctx.lineWidth = lw;
  // a colour picked in the selection bar lives in style.stroke; the default wire stroke keeps the greys
  const tinted = !!el.style.stroke && el.style.stroke.toLowerCase() !== WF.line.toLowerCase();
  const accent = tinted ? el.style.stroke : null;
  const ink = accent ?? WF.ink;
  const dis = isWireDisabled(el);
  const st = wireStateOf(el);
  ctx.strokeStyle = dis ? WF.disabledLine : (accent ?? WF.line);
  if (el.style.strokeStyle === "dashed") ctx.setLineDash([6, 4]);
  const showText = !editing && wireHasLabel(el.kind);
  const t = wireTextBox(el);
  switch (el.kind) {
    case "button": {
      const v = buttonVariant(el);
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
        ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
        ctx.fill();
        ctx.strokeStyle = dis ? WF.disabledLine : ink;
        ctx.stroke();
      } else {
        // text / ghost variant: no fill or border, clean clickable text button
        if (dis) {
          ctx.fillStyle = "rgba(159, 173, 186, 0.08)";
          ctx.fill();
        }
      }
      if (showText) {
        const iconSpec = WIRE_BUTTON_SIZES[wireSizeOf(el)].icon;
        const hasIc = !!el.icon && hasIcon(el.icon) && typeof Path2D !== "undefined";
        if (hasIc) {
          const gap = 6;
          const tw = Math.min(w - iconSpec - gap - 16, Math.ceil(textWidth(el.text || "", el.font)));
          const total = tw + iconSpec + gap;
          const startX = x + (w - total) / 2;
          const side = el.iconSide ?? "left";
          const iy = y + (h - iconSpec) / 2;
          if (side === "right") {
            label(
              ctx,
              el.text,
              { x: startX, y, w: tw, h },
              { ...el.font, align: "left" },
              t.colour,
              zoom,
              "middle",
              true,
            );
            safeDrawIcon(ctx, el.icon, { x: startX + tw + gap, y: iy, w: iconSpec, h: iconSpec }, t.colour);
          } else {
            safeDrawIcon(ctx, el.icon, { x: startX, y: iy, w: iconSpec, h: iconSpec }, t.colour);
            label(
              ctx,
              el.text,
              { x: startX + iconSpec + gap, y, w: tw, h },
              { ...el.font, align: "left" },
              t.colour,
              zoom,
              "middle",
              true,
            );
          }
        } else {
          label(ctx, el.text, t.box, el.font, t.colour, zoom, t.valign, true);
        }
      }
      ctx.setLineDash([]);
      return;
    }
    case "input": {
      if (st === "focused" || st === "error") {
        const ring = st === "error" ? WF.error : (accent ?? WF.focus);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 4);
        ctx.strokeStyle = ring + "33";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 3);
      ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle =
        st === "error"
          ? WF.error
          : st === "focused"
            ? (accent ?? WF.focus)
            : dis
              ? WF.disabledLine
              : (accent ?? "#9fadba");
      ctx.stroke();
      ctx.lineWidth = lw;
      if (el.icon) {
        const icColor = dis ? WF.disabledText : st === "error" ? WF.error : (accent ?? WF.muted);
        safeDrawIcon(ctx, el.icon, { x: x + 12, y: y + (h - 16) / 2, w: 16, h: 16 }, icColor);
      }
      break;
    }
    case "textarea": {
      if (st === "focused" || st === "error") {
        const ring = st === "error" ? WF.error : (accent ?? WF.focus);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 8);
        ctx.strokeStyle = ring + "33";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
      ctx.fill();
      ctx.lineWidth = st === "focused" || st === "error" ? 2 : lw;
      ctx.strokeStyle =
        st === "error"
          ? WF.error
          : st === "focused"
            ? (accent ?? WF.focus)
            : dis
              ? WF.disabledLine
              : (accent ?? WF.line);
      ctx.stroke();
      ctx.lineWidth = lw;
      // subtle resize grip in bottom-right corner
      ctx.beginPath();
      ctx.moveTo(x + w - 11, y + h - 4);
      ctx.lineTo(x + w - 4, y + h - 11);
      ctx.moveTo(x + w - 7, y + h - 4);
      ctx.lineTo(x + w - 4, y + h - 7);
      ctx.strokeStyle = WF.disabledLine;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.lineWidth = lw;
      break;
    }
    case "dropdown": {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
      ctx.fill();
      ctx.strokeStyle = dis ? WF.disabledLine : (accent ?? WF.line);
      ctx.stroke();
      const cx = x + w - 20;
      const cy = y + h / 2;
      const isOpen = !!el.open && !dis;
      ctx.beginPath();
      if (isOpen) {
        ctx.moveTo(cx - 5, cy + 2.5);
        ctx.lineTo(cx, cy - 2.5);
        ctx.lineTo(cx + 5, cy + 2.5);
      } else {
        ctx.moveTo(cx - 5, cy - 2.5);
        ctx.lineTo(cx, cy + 2.5);
        ctx.lineTo(cx + 5, cy - 2.5);
      }
      ctx.strokeStyle = dis ? WF.disabledText : (accent ?? WF.ink);
      ctx.stroke();
      if (isOpen) {
        const opts = cells(el.options || "Option 1, Option 2, Option 3");
        const rowH = 30;
        const menuY = y + h + 4;
        const menuH = opts.length * rowH + 8;
        ctx.save();
        ctx.shadowColor = "rgba(41, 56, 69, 0.12)";
        ctx.shadowBlur = 10 * zoom;
        ctx.shadowOffsetY = 3 * zoom;
        ctx.beginPath();
        ctx.roundRect(x, menuY, w, menuH, 6);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.roundRect(x, menuY, w, menuH, 6);
        ctx.strokeStyle = accent ?? WF.frameBorder;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        opts.forEach((opt, i) => {
          const ry = menuY + 4 + i * rowH;
          if (i === 0) {
            ctx.fillStyle = accent ? accent + "1a" : WF.soft;
            ctx.beginPath();
            ctx.roundRect(x + 4, ry, w - 8, rowH, 4);
            ctx.fill();
          }
          label(
            ctx,
            opt,
            { x: x + 12, y: ry, w: w - 24, h: rowH },
            { ...el.font, size: Math.min(el.font.size, 13), bold: i === 0, align: "left" },
            i === 0 ? ink : WF.ink,
            zoom,
            "middle",
            true,
          );
        });
      }
      break;
    }
    case "checkbox":
    case "radio": {
      const s = el.kind === "checkbox" ? 18 : 16;
      const by = y + (h - s) / 2;
      ctx.beginPath();
      if (el.kind === "checkbox") ctx.roundRect(x + 1, by, s, s, 3);
      else ctx.arc(x + 1 + s / 2, by + s / 2, s / 2, 0, Math.PI * 2);
      if (dis) {
        ctx.fillStyle = el.checked && el.kind === "checkbox" ? WF.disabledLine : WF.disabledFill;
        ctx.fill();
        ctx.lineWidth = el.kind === "checkbox" ? 2 : lw;
        ctx.strokeStyle = WF.disabledLine;
        ctx.stroke();
      } else {
        ctx.fillStyle = el.checked && el.kind === "checkbox" ? ink : "#ffffff";
        ctx.fill();
        ctx.lineWidth = el.kind === "checkbox" ? 2 : lw;
        ctx.strokeStyle = el.checked ? ink : (accent ?? (el.kind === "checkbox" ? "#c5ced6" : WF.line));
        ctx.stroke();
      }
      ctx.lineWidth = lw;
      if (el.checked && el.kind === "checkbox") {
        ctx.beginPath();
        ctx.moveTo(x + 5, by + 8.5);
        ctx.lineTo(x + 8, by + 11.5);
        ctx.lineTo(x + 13.5, by + 5);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (el.checked) {
        ctx.beginPath();
        ctx.arc(x + 1 + s / 2, by + s / 2, 4, 0, Math.PI * 2);
        ctx.fillStyle = dis ? WF.disabledText : ink;
        ctx.fill();
      }
      break;
    }
    case "switch": {
      const tw = 34,
        th = 20;
      const ty = y + (h - th) / 2;
      ctx.beginPath();
      ctx.roundRect(x + 1, ty, tw, th, th / 2);
      ctx.fillStyle = dis ? "#e2e8ee" : el.checked ? ink : (accent ?? WF.mid);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(el.checked ? x + 1 + tw - th / 2 : x + 1 + th / 2, ty + th / 2, th / 2 - 3, 0, Math.PI * 2);
      ctx.fillStyle = dis ? "#f8fafc" : "#ffffff";
      ctx.fill();
      break;
    }
    case "avatar": {
      const shape = avatarShapeOf(el);
      const r = Math.min(w, h) / 2;
      const cx = x + w / 2,
        cy = y + h / 2;
      ctx.save();
      ctx.beginPath();
      if (shape === "square") ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.22);
      else ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = accent ? accent + "28" : WF.soft;
      ctx.fill();
      ctx.clip();
      const initials = Array.from(el.text.trim()).slice(0, 3).join("").toUpperCase();
      if (initials) {
        const fs = Math.max(11, Math.round(Math.min(w, h) * 0.36));
        label(
          ctx,
          initials,
          { x, y, w, h },
          { size: fs, bold: true, align: "center" },
          accent ?? WF.ink,
          zoom,
          "middle",
        );
      } else {
        ctx.fillStyle = accent ?? WF.mid;
        ctx.beginPath();
        ctx.arc(cx, cy - r * 0.18, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx, cy + r * 0.86, r * 0.68, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.setLineDash([]);
      return;
    }
    case "image": {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fillStyle = accent ? accent + "33" : WF.soft;
      ctx.fill();
      const s = Math.min(w, h) * 0.34;
      const cx = x + w / 2,
        cy = y + h / 2;
      ctx.fillStyle = accent ?? WF.mid;
      ctx.beginPath();
      ctx.moveTo(cx - s, cy + s * 0.55);
      ctx.lineTo(cx - s * 0.3, cy - s * 0.25);
      ctx.lineTo(cx + s * 0.1, cy + s * 0.2);
      ctx.lineTo(cx + s * 0.45, cy - s * 0.1);
      ctx.lineTo(cx + s, cy + s * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + s * 0.45, cy - s * 0.55, s * 0.17, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "line":
      ctx.beginPath();
      if (isVerticalLine(el)) {
        ctx.moveTo(x + w / 2, y);
        ctx.lineTo(x + w / 2, y + h);
      } else {
        ctx.moveTo(x, y + h / 2);
        ctx.lineTo(x + w, y + h / 2);
      }
      ctx.stroke();
      break;
    case "link": {
      if (showText) {
        label(ctx, el.text, t.box, el.font, t.colour, zoom, t.valign, true);
        const tw = Math.min(w, Math.ceil(textWidth(el.text, el.font)));
        if (tw > 0 && el.font.size * zoom >= 4) {
          const uy = y + h / 2 + el.font.size * 0.52;
          ctx.beginPath();
          ctx.moveTo(x, uy);
          ctx.lineTo(x + tw, uy);
          ctx.strokeStyle = t.colour;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      return;
    }
    case "annotation":
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
      ctx.fillStyle = accent ?? WF.note;
      ctx.fill();
      break;
    case "cross":
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + h);
      ctx.stroke();
      break;
    case "slider":
    case "progress": {
      const pctText = `${Math.round(Math.max(0, Math.min(1, el.value)) * 100)}%`;
      const pctFont: TextStyle = { size: 12, bold: true, align: "right" };
      const pctNeed = Math.ceil(textWidth(pctText, pctFont)) + 2;
      // Beside the bar only when both stay readable. On a very narrow bar, keep the bar
      // full width and leave the percentage to the selection toolbar.
      const showPct = el.kind === "progress" && !!el.showValue && w >= pctNeed + 6 + 24;
      const pctW = showPct ? pctNeed : 0;
      const pctGap = showPct ? 6 : 0;
      const barW = showPct ? Math.max(0, w - pctW - pctGap) : w;
      const th = el.kind === "slider" ? 4 : Math.min(h, 8);
      const ty = y + (h - th) / 2;
      const v = Math.max(0, Math.min(1, el.value));
      ctx.fillStyle = dis ? "#e6ebf0" : WF.mid;
      ctx.beginPath();
      ctx.roundRect(x, ty, barW, th, th / 2);
      ctx.fill();
      ctx.fillStyle = dis ? WF.disabledLine : (accent ?? WF.ink);
      ctx.beginPath();
      ctx.roundRect(x, ty, Math.min(barW, Math.max(th, barW * v)), th, th / 2);
      ctx.fill();
      if (el.kind === "slider") {
        ctx.beginPath();
        ctx.arc(x + barW * v, y + h / 2, 9, 0, Math.PI * 2);
        ctx.fillStyle = dis ? WF.disabledFill : "#ffffff";
        ctx.fill();
        ctx.strokeStyle = dis ? WF.disabledLine : (accent ?? WF.ink);
        ctx.stroke();
      } else if (showPct) {
        label(
          ctx,
          pctText,
          { x: x + w - pctW, y: y - 4, w: pctW, h: h + 8 },
          pctFont,
          accent ?? WF.ink,
          zoom,
          "middle",
        );
      }
      break;
    }
    case "tabs": {
      const names = tabNamesOf(el);
      const active = activeTabOf(el);
      const n = names.length;
      const cw = w / n;
      ctx.beginPath();
      ctx.moveTo(x, y + h - 0.75);
      ctx.lineTo(x + w, y + h - 0.75);
      ctx.strokeStyle = WF.mid;
      ctx.stroke();
      ctx.fillStyle = accent ?? WF.ink;
      ctx.fillRect(x + active * cw + 8, y + h - 3, Math.max(12, cw - 16), 3);
      if (!editing && el.font.size * zoom >= 4)
        names.forEach((name, i) =>
          label(
            ctx,
            name,
            { x: x + i * cw + 4, y, w: cw - 8, h: h - 3 },
            { ...el.font, align: "center", bold: i === active },
            i === active ? (accent ?? WF.ink) : WF.muted,
            zoom,
            "middle",
            true,
          ),
        );
      return;
    }
    case "tabs-mobile": {
      // Whimsical-style mobile bottom tab bar: clean white bar, top divider, icon + label per tab, active highlight
      const names = tabNamesOf(el);
      const active = activeTabOf(el);
      const showIcons = el.showIcons !== false;
      const n = names.length;
      const cw = w / n;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = WF.frameBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      // crisp top divider line
      ctx.beginPath();
      ctx.moveTo(x, y + 0.5);
      ctx.lineTo(x + w, y + 0.5);
      ctx.strokeStyle = WF.mid;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      // active tab top indicator bar
      ctx.fillStyle = accent ?? WF.ink;
      ctx.beginPath();
      ctx.roundRect(x + active * cw + cw * 0.22, y, cw * 0.56, 2.5, [0, 0, 2, 2]);
      ctx.fill();

      names.forEach((name, i) => {
        const isAct = i === active;
        const col = isAct ? (accent ?? WF.ink) : WF.muted;
        const tx = x + i * cw;
        if (showIcons) {
          const icSize = Math.min(20, Math.max(14, h * 0.34));
          const icY = y + Math.max(6, h * 0.16);
          if (isAct && accent) {
            ctx.fillStyle = accent + "18";
            ctx.beginPath();
            ctx.roundRect(tx + cw / 2 - 18, icY - 3, 36, icSize + 6, (icSize + 6) / 2);
            ctx.fill();
          }
          safeDrawIcon(
            ctx,
            tabIconAt(el, i),
            { x: tx + (cw - icSize) / 2, y: icY, w: icSize, h: icSize },
            col,
            isAct ? "colour" : "outline",
          );
          if (!editing && el.font.size * zoom >= 3.5) {
            label(
              ctx,
              name,
              { x: tx + 2, y: icY + icSize + 2, w: cw - 4, h: Math.max(14, h - (icY - y) - icSize - 4) },
              { size: Math.min(12, el.font.size), bold: isAct, align: "center" },
              col,
              zoom,
              "middle",
              true,
            );
          }
        } else if (!editing && el.font.size * zoom >= 4) {
          label(
            ctx,
            name,
            { x: tx + 4, y, w: cw - 8, h },
            { size: Math.max(12, el.font.size), bold: isAct, align: "center" },
            col,
            zoom,
            "middle",
            true,
          );
        }
      });
      ctx.setLineDash([]);
      return;
    }
    case "tabs-vertical": {
      const names = tabNamesOf(el);
      const active = activeTabOf(el);
      const n = names.length;
      const rh = h / n;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      // right divider line
      ctx.beginPath();
      ctx.moveTo(x + w - 0.75, y);
      ctx.lineTo(x + w - 0.75, y + h);
      ctx.strokeStyle = WF.mid;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // active row highlight + left accent bar
      const ay = y + active * rh;
      ctx.fillStyle = accent ? accent + "18" : WF.soft;
      ctx.beginPath();
      ctx.roundRect(x + 2, ay + 2, w - 5, Math.max(12, rh - 4), 4);
      ctx.fill();
      ctx.fillStyle = accent ?? WF.ink;
      ctx.fillRect(x, ay + 4, 3, Math.max(10, rh - 8));
      if (!editing && el.font.size * zoom >= 4) {
        names.forEach((name, i) =>
          label(
            ctx,
            name,
            { x: x + 12, y: y + i * rh, w: w - 18, h: rh },
            { ...el.font, align: "left", bold: i === active },
            i === active ? (accent ?? WF.ink) : WF.muted,
            zoom,
            "middle",
            true,
          ),
        );
      }
      ctx.setLineDash([]);
      return;
    }
    case "table": {
      const names = cells(el.text);
      const cols = Math.max(1, names.length);
      const rowH = 36;
      const rows = Math.max(1, Math.floor(h / rowH));
      const cw = (w - 24) / cols;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent ? accent + "33" : WF.soft;
      ctx.beginPath();
      ctx.roundRect(x + 0.75, y + 0.75, w - 1.5, Math.min(rowH, h) - 0.75, [5.25, 5.25, 0, 0]);
      ctx.fill();
      ctx.strokeStyle = accent ?? WF.mid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let r = 1; r < rows; r++) {
        ctx.moveTo(x, y + r * rowH);
        ctx.lineTo(x + w, y + r * rowH);
      }
      ctx.stroke();
      ctx.fillStyle = accent ?? WF.mid;
      for (let r = 1; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const bw = Math.min(cw - 16, cw * (0.45 + ((r * 3 + c * 5) % 4) * 0.1));
          ctx.beginPath();
          ctx.roundRect(x + 12 + c * cw, y + r * rowH + rowH / 2 - 4, bw, 8, 4);
          ctx.fill();
        }
      if (!editing && el.font.size * zoom >= 4)
        names.forEach((name, i) =>
          label(
            ctx,
            name,
            { x: x + 12 + i * cw, y, w: cw - 8, h: Math.min(rowH, h) },
            { ...el.font, bold: true, align: "left", size: el.font.size - 1 },
            WF.ink,
            zoom,
            "middle",
            true,
          ),
        );
      return;
    }
  }
  if (showText) {
    if (el.kind === "textarea") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    label(
      ctx,
      el.text,
      t.box,
      el.font,
      t.colour,
      zoom,
      t.valign,
      el.kind === "checkbox" ||
        el.kind === "radio" ||
        el.kind === "switch" ||
        el.kind === "dropdown" ||
        el.kind === "input",
    );
    if (el.kind === "textarea") ctx.restore();
  }
  ctx.setLineDash([]);
}

const BEZEL = "#9fadba";
const BEZEL_DOT = "#8f9eac";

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
