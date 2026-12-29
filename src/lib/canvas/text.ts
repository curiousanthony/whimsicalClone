import type { TextStyle } from "./types";

/** Font stack used everywhere on the canvas (Dinsical is bundled, OFL). */
export const FONT_FAMILY = '"Dinsical", -apple-system, BlinkMacSystemFont, sans-serif';
export const LINE_HEIGHT = 1.3;
export const TEXT_SIZES = [
  { label: "S", size: 12 },
  { label: "M", size: 14 },
  { label: "L", size: 20 },
  { label: "XL", size: 32 },
] as const;

export const TEXT_SIZES_ALL = [
  { id: "xs", label: "XS", size: 10 },
  { id: "s", label: "S", size: 12 },
  { id: "m", label: "M", size: 14 },
  { id: "l", label: "L", size: 20 },
  { id: "xl", label: "XL", size: 32 },
  { id: "xxl", label: "XXL", size: 48 },
] as const;

export function fontCss(f: Pick<TextStyle, "size" | "bold">): string {
  return `${f.bold ? 600 : 400} ${f.size}px ${FONT_FAMILY}`;
}

type Measure = (s: string) => number;
let measureCtx: CanvasRenderingContext2D | null | undefined;

/** Text width in world pixels; falls back to an estimate where there is no canvas (unit tests). */
export function measurer(f: Pick<TextStyle, "size" | "bold">): Measure {
  if (measureCtx === undefined) {
    try {
      measureCtx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
    } catch {
      measureCtx = null;
    }
  }
  const ctx = measureCtx;
  if (!ctx) return (s) => s.length * f.size * (f.bold ? 0.58 : 0.54);
  const css = fontCss(f);
  return (s) => {
    ctx.font = css;
    return ctx.measureText(s).width;
  };
}

const cache = new Map<string, string[]>();

/** Word-wraps `text` to `maxWidth`; long words are broken by character. Cached. */
export function wrapText(text: string, maxWidth: number, f: Pick<TextStyle, "size" | "bold">): string[] {
  const key = `${f.size}|${f.bold ? 1 : 0}|${Math.round(maxWidth)}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = measurer(f);
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    if (para === "") {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of para.split(/(\s+)/)) {
      if (word === "") continue;
      const next = line + word;
      if (m(next) <= maxWidth || line === "") {
        if (m(next) <= maxWidth || /\s/.test(word)) {
          line = next;
          continue;
        }
        // single word wider than the box: break by character
        let chunk = line;
        for (const ch of word) {
          if (m(chunk + ch) > maxWidth && chunk !== "") {
            lines.push(chunk);
            chunk = ch;
          } else chunk += ch;
        }
        line = chunk;
        continue;
      }
      lines.push(line.trimEnd());
      line = word.trimStart();
    }
    lines.push(line.trimEnd());
  }
  if (cache.size > 4000) cache.clear();
  cache.set(key, lines);
  return lines;
}

/** Height needed for `text` wrapped at `maxWidth`. */
export function textHeight(text: string, maxWidth: number, f: TextStyle): number {
  const n = Math.max(1, wrapText(text || " ", maxWidth, f).length);
  return Math.ceil(n * f.size * LINE_HEIGHT);
}

/** Width of the longest line, for auto-width text. */
export function textWidth(text: string, f: TextStyle): number {
  const m = measurer(f);
  return Math.ceil(Math.max(0, ...text.split("\n").map((l) => m(l))));
}
