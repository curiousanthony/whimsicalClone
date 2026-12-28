/**
 * Wireframe mode (spec §1.8): device frames and low-fidelity components.
 * Greyscale on purpose, so a wireframe reads as a sketch of structure, not a visual design.
 * The look is this app's own; the element set and keys follow Whimsical's wireframes.
 */
import { newId } from "./ids";
import { defaultStyle } from "./style";
import { FONT_FAMILY, LINE_HEIGHT, fontCss, textWidth, wrapText } from "./text";
import type { DeviceKind, FrameElement, Rect, TextStyle, WireElement, WireKind } from "./types";

export const WF = {
  ink: "#293845",
  line: "#b4bfca",
  soft: "#e9eef2",
  mid: "#d3dbe2",
  muted: "#8a99a8",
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
  textarea: "Textarea",
  slider: "Slider",
  progress: "Progress bar",
  table: "Table",
};

const DEFAULT_TEXT: Partial<Record<WireKind, string>> = {
  button: "Button",
  input: "Placeholder",
  checkbox: "Checkbox",
  radio: "Radio button",
  switch: "Switch",
  link: "Link",
  dropdown: "Select",
  tabs: "Tab 1, Tab 2, Tab 3",
  textarea: "Write something…",
  table: "Name, Role, Status",
  annotation: "1",
};

/** Components whose label can be edited (↩ or double-click). */
export function wireHasLabel(kind: WireKind): boolean {
  return kind in DEFAULT_TEXT;
}

export const isWireTool = (t: string) => t.startsWith("wire:");
export const isFrameTool = (t: string) => t.startsWith("frame:");
export const wireKindOf = (t: string) => t.slice(5) as WireKind;
export const deviceOf = (t: string) => t.slice(6) as DeviceKind;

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
  return { size: 14, bold: false, align: "left" };
}

export function makeWire(kind: WireKind, r: Rect, extra: Partial<WireElement> = {}): WireElement {
  return {
    ...baseOf(r),
    type: "wire",
    kind,
    text: DEFAULT_TEXT[kind] ?? "",
    font: wireFont(kind),
    // checkboxes start empty (white box), as in Whimsical
    checked: kind !== "button" ? kind === "radio" || kind === "switch" : true,
    value: kind === "progress" ? 0.6 : 0.4,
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
    case "button":
      return tw + 32 > el.w ? tw + 32 : null;
    default:
      return null;
  }
}

/** Lines are a 12 px tall (or wide) hit box with the stroke through the middle. */
export const isVerticalLine = (el: WireElement) => el.kind === "line" && el.h > el.w;

/** Where a component's label sits (world), and how it is aligned. */
export function wireTextBox(el: WireElement): { box: Rect; valign: "top" | "middle"; colour: string } {
  const { x, y, w, h } = el;
  switch (el.kind) {
    case "button":
      return {
        box: { x: x + 8, y, w: w - 16, h },
        valign: "middle",
        colour: el.checked ? "#ffffff" : WF.ink,
      };
    case "input":
      return { box: { x: x + 12, y, w: w - 24, h }, valign: "middle", colour: WF.muted };
    case "dropdown":
      return { box: { x: x + 12, y, w: w - 40, h }, valign: "middle", colour: WF.ink };
    case "checkbox":
    case "radio":
      return { box: { x: x + 26, y, w: w - 26, h }, valign: "middle", colour: WF.ink };
    case "switch":
      return { box: { x: x + 44, y, w: w - 44, h }, valign: "middle", colour: WF.ink };
    case "link":
      return { box: { x, y, w, h }, valign: "middle", colour: WF.link };
    case "annotation":
      return { box: { x, y, w, h }, valign: "middle", colour: "#ffffff" };
    case "textarea":
      return { box: { x: x + 12, y: y + 10, w: w - 24, h: h - 20 }, valign: "top", colour: WF.muted };
    case "tabs":
      return { box: { x: x + 4, y, w: w - 8, h }, valign: "middle", colour: WF.ink };
    case "table":
      return { box: { x: x + 12, y, w: w - 24, h: Math.min(h, 36) }, valign: "middle", colour: WF.ink };
    default:
      return { box: { x, y, w, h }, valign: "middle", colour: WF.ink };
  }
}

const cells = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: Rect,
  f: TextStyle,
  colour: string,
  zoom: number,
  valign: "top" | "middle",
) {
  if (f.size * zoom < 4 || !text) return;
  const lines = wrapText(text, Math.max(4, box.w), f);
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

export function drawWire(ctx: CanvasRenderingContext2D, el: WireElement, zoom: number, editing: boolean) {
  const { x, y, w, h } = el;
  const lw = 1.5;
  ctx.lineWidth = lw;
  // a colour picked in the selection bar lives in style.stroke; the default wire stroke keeps the greys
  const tinted = !!el.style.stroke && el.style.stroke.toLowerCase() !== WF.line.toLowerCase();
  const accent = tinted ? el.style.stroke : null;
  const ink = accent ?? WF.ink;
  ctx.strokeStyle = accent ?? WF.line;
  if (el.style.strokeStyle === "dashed") ctx.setLineDash([6, 4]);
  const showText = !editing && wireHasLabel(el.kind);
  const t = wireTextBox(el);
  switch (el.kind) {
    case "button":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      if (el.checked) {
        ctx.fillStyle = accent ?? "#4d5d6c";
        ctx.fill();
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.stroke();
      }
      break;
    case "input":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = accent ?? "#9fadba";
      ctx.stroke();
      ctx.lineWidth = lw;
      break;
    case "dropdown":
    case "textarea":
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.stroke();
      if (el.kind === "dropdown") {
        const cx = x + w - 20;
        const cy = y + h / 2;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy - 2.5);
        ctx.lineTo(cx, cy + 2.5);
        ctx.lineTo(cx + 5, cy - 2.5);
        ctx.strokeStyle = accent ?? WF.ink;
        ctx.stroke();
      }
      break;
    case "checkbox":
    case "radio": {
      const s = el.kind === "checkbox" ? 18 : 16;
      const by = y + (h - s) / 2;
      ctx.beginPath();
      if (el.kind === "checkbox") ctx.roundRect(x + 1, by, s, s, 3);
      else ctx.arc(x + 1 + s / 2, by + s / 2, s / 2, 0, Math.PI * 2);
      ctx.fillStyle = el.checked && el.kind === "checkbox" ? ink : "#ffffff";
      ctx.fill();
      ctx.lineWidth = el.kind === "checkbox" ? 2 : lw;
      ctx.strokeStyle = el.checked ? ink : (accent ?? (el.kind === "checkbox" ? "#c5ced6" : WF.line));
      ctx.stroke();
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
        ctx.fillStyle = ink;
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
      ctx.fillStyle = el.checked ? ink : (accent ?? WF.mid);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(el.checked ? x + 1 + tw - th / 2 : x + 1 + th / 2, ty + th / 2, th / 2 - 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      break;
    }
    case "avatar": {
      const r = Math.min(w, h) / 2;
      const cx = x + w / 2,
        cy = y + h / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = accent ? accent + "33" : WF.soft;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = accent ?? WF.mid;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.18, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.86, r * 0.68, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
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
      const th = el.kind === "slider" ? 4 : Math.min(h, 8);
      const ty = y + (h - th) / 2;
      const v = Math.max(0, Math.min(1, el.value));
      ctx.fillStyle = WF.mid;
      ctx.beginPath();
      ctx.roundRect(x, ty, w, th, th / 2);
      ctx.fill();
      ctx.fillStyle = accent ?? WF.ink;
      ctx.beginPath();
      ctx.roundRect(x, ty, Math.max(th, w * v), th, th / 2);
      ctx.fill();
      if (el.kind === "slider") {
        ctx.beginPath();
        ctx.arc(x + w * v, y + h / 2, 9, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = accent ?? WF.ink;
        ctx.stroke();
      }
      break;
    }
    case "tabs": {
      const names = cells(el.text);
      const n = Math.max(1, names.length);
      const cw = w / n;
      ctx.beginPath();
      ctx.moveTo(x, y + h - 0.75);
      ctx.lineTo(x + w, y + h - 0.75);
      ctx.strokeStyle = accent ?? WF.mid;
      ctx.stroke();
      ctx.fillStyle = accent ?? WF.ink;
      ctx.fillRect(x + 8, y + h - 3, cw - 16, 3);
      if (!editing && el.font.size * zoom >= 4)
        names.forEach((name, i) =>
          label(
            ctx,
            name,
            { x: x + i * cw + 4, y, w: cw - 8, h: h - 3 },
            { ...el.font, align: "center", bold: i === 0 },
            i === 0 ? (accent ?? WF.ink) : WF.muted,
            zoom,
            "middle",
          ),
        );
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
          ),
        );
      return;
    }
  }
  if (showText) label(ctx, el.text, t.box, el.font, t.colour, zoom, t.valign);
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
