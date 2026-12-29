import { measurer, wrapText } from "./text";
import type { TextStyle, WireElement } from "./types";

const LATIN_SENTENCES = [
  "Si ergo illa tantum fastidium compesce contra naturalem usum habili, quem habetis vestra potestate, non aliud quam aversantur incurrere.",
  "Sed si ipse aliquod bonum quaeris, in te ipso invenies, neque externis rebus pendebis cum tranquillitas animi adest.",
  "Sic de isto et tutius perducit ad actum ipsum, ut si dico Ego autem vadam lavari, ut mens mea in statu naturae conformior.",
  "Et similiter circa alias res omnes quas cotidie agimus, si quid impedimenti intervenerit, prompte ac placide feremus.",
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
  "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  "Non est ad astra mollis e terris via, sed constantia et disciplina mentis iter rectum semper ostendunt.",
  "Quidquid bene dictum est ab ullo meum est, nam veritas communis possessio omnium hominum manet.",
  "Nemo potest personam diu ferre, nam ficta cito in naturam suam recidunt cum veritas tandem apparet.",
  "Vita brevis est, ars longa, occasio praeceps, experimentum periculosum, iudicium difficile atque arduum.",
  "Aequam memento rebus in arduis servare mentem, non secus in bonis ab insolenti temperatam laetitia.",
  "Fortuna fortes adiuvat, sed sapientia moderatur impetum et consilium dat antequam manus operi admoveatur.",
  "Omnia mutantur, nihil interit, atque ex vetustis formis novae species continuo nascuntur per saecula.",
  "Nulla dies sine linea, nam parva cotidie facta tandem magnum opus perficiunt sine strepitu aut festinatione.",
  "In medio stat virtus, ubi neque nimium neque parum locum habet, sed mensura recta omnia gubernat.",
  "Sapere aude, incipe, qui recte vivendi prorogat horam rusticus exspectat dum defluat amnis labitur et labetur.",
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nextLoremSeed(prev?: number): number {
  const base = Math.floor(Math.random() * 0x7fffffff) + 1;
  if (prev !== undefined && base === prev) return (base % 0x7ffffffe) + 1;
  return base;
}

export interface LoremLayout {
  lines: string[];
  lineHeight: number;
}

/**
 * Whimsical's Text, lorem / Text, block metrics, measured at 100% zoom from the reference captures:
 * XS 13 px text on 16 px lines with 13 px bars, M 18 px on 24 px lines with 19 px bars,
 * XL 26 px on 36 px lines with 30 px bars. Other sizes follow the same proportions.
 */
const LOREM_METRICS: { size: number; line: number; bar: number; gap: number }[] = [
  { size: 13, line: 16, bar: 13, gap: 4 },
  { size: 15, line: 20, bar: 16, gap: 4.5 },
  { size: 18, line: 24, bar: 19, gap: 5 },
  { size: 22, line: 30, bar: 24, gap: 6 },
  { size: 26, line: 36, bar: 30, gap: 7 },
  { size: 32, line: 44, bar: 37, gap: 9 },
  { size: 40, line: 55, bar: 46, gap: 11 },
  { size: 48, line: 66, bar: 55, gap: 13 },
  { size: 56, line: 77, bar: 64, gap: 15 },
  { size: 64, line: 88, bar: 73, gap: 17 },
  { size: 72, line: 99, bar: 82, gap: 19 },
  { size: 84, line: 116, bar: 96, gap: 22 },
];

function metricsFor(size: number) {
  let best = LOREM_METRICS[2]!;
  for (const m of LOREM_METRICS) if (Math.abs(m.size - size) < Math.abs(best.size - size)) best = m;
  const k = size / best.size;
  return { line: best.line * k, bar: best.bar * k, gap: best.gap * k };
}

export function loremLineHeight(font: Pick<TextStyle, "size">): number {
  return Math.max(8, Math.round(metricsFor(font.size).line));
}

export function blockBarHeight(font: Pick<TextStyle, "size" | "bold">): number {
  const bar = metricsFor(font.size).bar;
  return Math.max(4, Math.round(font.bold ? bar * 1.15 : bar));
}

export function blockWordGap(font: Pick<TextStyle, "size">): number {
  return Math.max(2, Math.round(metricsFor(font.size).gap));
}

/** Horizontal inset of the text/bars from the box edge (Whimsical: none). */
export const LOREM_PAD_X = 0;

/**
 * Top of the first line box. Lines are stacked at `lineHeight`; a line is only drawn when its
 * whole line box fits inside the height, so resizing never leaves a half-clipped line.
 */
export const LOREM_PAD_TOP = 0;

// Whimsical paragraphs are short: about 3-5 lines each at M in a 300 px box.
const PARAGRAPH_SENTENCES = [1, 2, 1, 1, 2];

/** Deterministic paragraph stream for a seed, independent of the box size. */
function paragraphStream(seed: number, count: number): string[] {
  const rand = mulberry32(seed || 1);
  const out: string[] = [];
  let cursor = Math.floor(rand() * LATIN_SENTENCES.length);
  for (let p = 0; p < count; p++) {
    const n = PARAGRAPH_SENTENCES[p % PARAGRAPH_SENTENCES.length]!;
    const parts: string[] = [];
    for (let i = 0; i < n; i++) {
      parts.push(LATIN_SENTENCES[cursor % LATIN_SENTENCES.length]!);
      cursor += 1 + Math.floor(rand() * 2);
    }
    out.push(parts.join(" "));
  }
  return out;
}

/**
 * Lays out the placeholder text stream for a seed inside (w × h).
 * The stream depends only on the seed: width re-wraps it and height reveals or hides whole lines,
 * so restoring a size restores the same text. Paragraphs are separated by one blank line.
 */
export function generateLoremLayout(w: number, h: number, font: TextStyle, seed: number): LoremLayout {
  const lineHeight = loremLineHeight(font);
  const slots = Math.max(0, Math.floor((h - LOREM_PAD_TOP + 0.01) / lineHeight));
  const maxW = Math.max(8, w - LOREM_PAD_X * 2);
  const lines: string[] = [];
  if (slots === 0) return { lines, lineHeight };
  const paras = paragraphStream(seed, Math.ceil(slots / 2) + 2);
  for (let p = 0; p < paras.length && lines.length < slots; p++) {
    if (p > 0) {
      // Blank line between paragraphs; skip it when it would be the last visible slot.
      if (lines.length + 1 >= slots) break;
      lines.push("");
    }
    for (const ln of wrapText(paras[p]!, maxW, font)) {
      if (lines.length >= slots) break;
      lines.push(ln);
    }
  }
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return { lines, lineHeight };
}

/** Exact visible Latin text for Convert To Text (works in both lorem and block modes). */
export function visibleLoremText(el: WireElement): string {
  const { lines } = generateLoremLayout(el.w, el.h, el.font, el.seed ?? 1);
  const paragraphs: string[] = [];
  let cur: string[] = [];
  for (const ln of lines) {
    if (ln === "") {
      if (cur.length) {
        paragraphs.push(cur.join(" "));
        cur = [];
      }
    } else {
      cur.push(ln);
    }
  }
  if (cur.length) paragraphs.push(cur.join(" "));
  return paragraphs.join("\n\n");
}

export interface BlockWord {
  x: number;
  w: number;
}

/** Word-shaped block positions for a single wrapped line in Text, block mode. */
export function blockLineWords(line: string, boxW: number, font: TextStyle): BlockWord[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  const measure = measurer(font);
  const words = trimmed.split(/\s+/).filter(Boolean);
  const gap = blockWordGap(font);
  const widths: number[] = [];
  let totalW = 0;
  for (let i = 0; i < words.length; i++) {
    const ww = Math.max(Math.round(font.size * 0.6), Math.round(measure(words[i]!)));
    const nextTotal = totalW + (i > 0 ? gap : 0) + ww;
    if (nextTotal > boxW && i > 0) break;
    widths.push(Math.min(ww, boxW));
    totalW = Math.min(boxW, nextTotal);
  }
  let startX = 0;
  if (font.align === "center") startX = Math.max(0, (boxW - totalW) / 2);
  else if (font.align === "right") startX = Math.max(0, boxW - totalW);

  const out: BlockWord[] = [];
  let cx = startX;
  for (const ww of widths) {
    out.push({ x: cx, w: ww });
    cx += ww + gap;
  }
  return out;
}
