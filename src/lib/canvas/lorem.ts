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
 * Generates deterministic Latin lines that fit inside (w × h) at the element's font settings.
 * Larger boxes naturally produce multiple paragraphs separated by blank lines.
 */
export function generateLoremLayout(w: number, h: number, font: TextStyle, seed: number): LoremLayout {
  const lineHeight = Math.max(12, Math.round(font.size * 1.45));
  const maxLines = Math.max(1, Math.floor((h + 2) / lineHeight));
  const maxW = Math.max(24, w - 4);
  const rand = mulberry32(seed || 1);

  const lines: string[] = [];
  let cursor = Math.floor(rand() * LATIN_SENTENCES.length);
  let paraIndex = 0;

  while (lines.length < maxLines) {
    // Build a paragraph of 2..4 sentences
    const sentCount = 2 + Math.floor(rand() * 3);
    const parts: string[] = [];
    for (let i = 0; i < sentCount; i++) {
      parts.push(LATIN_SENTENCES[cursor % LATIN_SENTENCES.length]!);
      cursor += 1 + Math.floor(rand() * 3);
    }
    const wrapped = wrapText(parts.join(" "), maxW, font);
    // Keep paragraphs around 3..5 lines when space allows multiple paragraphs
    const targetParaLines = maxLines > 5 ? 3 + (paraIndex % 2) : maxLines;
    const take = wrapped.slice(0, Math.min(targetParaLines, maxLines - lines.length));
    for (const ln of take) lines.push(ln);
    paraIndex++;
    // Add blank line between paragraphs if there is room for at least 1 more line after it
    if (lines.length + 1 < maxLines && maxLines > 5) {
      lines.push("");
    }
  }

  // Trim any trailing empty line
  while (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return { lines, lineHeight };
}

/** Exact visible Latin text for Convert To Text (works in both lorem and block modes). */
export function visibleLoremText(el: WireElement): string {
  const { lines } = generateLoremLayout(el.w, el.h, el.font, el.seed ?? 1);
  // Join contiguous lines within a paragraph with spaces, keep paragraph breaks as double newlines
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
export function blockLineWords(
  line: string,
  boxW: number,
  font: TextStyle,
  isLastLine: boolean,
): BlockWord[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  const measure = measurer(font);
  const rawWords = trimmed.split(/\s+/).filter(Boolean);
  // In block mode, shorten the last line of a paragraph slightly if it's nearly full so it looks natural
  const words = isLastLine && rawWords.length > 2 ? rawWords.slice(0, rawWords.length - 1) : rawWords;
  const gap = Math.max(3, Math.round(font.size * 0.32));
  const widths: number[] = [];
  let totalW = 0;
  for (let i = 0; i < words.length; i++) {
    const ww = Math.max(Math.round(font.size * 0.7), Math.round(measure(words[i]!)));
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
