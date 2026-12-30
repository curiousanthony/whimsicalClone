/**
 * Markdown callout mapping and helpers for the note panel editor (#49).
 *
 * Whimsical's five callouts map 1-to-1 onto GitHub's five native GFM alert tags so that every
 * callout degrades gracefully into a styled alert box in GitHub and other Markdown readers, while
 * round-tripping losslessly inside Whimsy:
 *
 *   Whimsical   Stored as        Also accepted on read   Look
 *   ---------   --------------   ---------------------   --------------------
 *   info        > [!NOTE]        > [!INFO]               Blue (#cbe1f7), ℹ
 *   tip         > [!TIP]         > [!TIP]                Green (#def4f0), 👍
 *   question    > [!IMPORTANT]   > [!QUESTION]           Blue (#cbe1f7), ?
 *   warning     > [!WARNING]     > [!WARNING]            Yellow (#fceec9), ⚠
 *   alarm       > [!CAUTION]     > [!ALARM]              Orange (#fdeadf), ⏰
 *
 * Milkdown's remark serializer escapes "[" at the start of a paragraph, so we map callout headers
 * to an internal marker paragraph on the way into Milkdown and restore the GFM tag on the way out.
 */

export const CALLOUT_KINDS = ["warning", "info", "question", "tip", "alarm"] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

export interface CalloutMeta {
  kind: CalloutKind;
  label: string;
  /** Canonical GFM alert tag written to Markdown. */
  tag: string;
  /** Background colour matching Whimsical. */
  bg: string;
  /** Accent / icon colour. */
  accent: string;
}

export const CALLOUT_META: Record<CalloutKind, CalloutMeta> = {
  warning: { kind: "warning", label: "Warning", tag: "WARNING", bg: "#fceec9", accent: "#b47100" },
  info: { kind: "info", label: "Info", tag: "NOTE", bg: "#cbe1f7", accent: "#1c6bb0" },
  question: { kind: "question", label: "Question", tag: "IMPORTANT", bg: "#cbe1f7", accent: "#1c6bb0" },
  tip: { kind: "tip", label: "Tip", tag: "TIP", bg: "#def4f0", accent: "#137a63" },
  alarm: { kind: "alarm", label: "Alarm", tag: "CAUTION", bg: "#fdeadf", accent: "#c24d18" },
};

const TAG_TO_KIND: Record<string, CalloutKind> = {
  WARNING: "warning",
  NOTE: "info",
  INFO: "info",
  IMPORTANT: "question",
  QUESTION: "question",
  TIP: "tip",
  CAUTION: "alarm",
  ALARM: "alarm",
};

const MARKER_PREFIX = "WHIMSYCALLOUT_";
const MARKER_EXACT = /^WHIMSYCALLOUT_(WARNING|INFO|QUESTION|TIP|ALARM)$/;

export function calloutKindFromMarker(text: string): CalloutKind | null {
  const m = MARKER_EXACT.exec(text.trim());
  return m ? (m[1]!.toLowerCase() as CalloutKind) : null;
}

export function calloutMarker(kind: CalloutKind): string {
  return MARKER_PREFIX + kind.toUpperCase();
}

export function calloutKindFromTag(tag: string): CalloutKind | null {
  return TAG_TO_KIND[tag.toUpperCase()] ?? null;
}

/**
 * Turns `> [!TAG]` callout headers into a standalone marker paragraph inside the blockquote so
 * Milkdown parses the blockquote with a `callout` attribute without escaping `[`.
 */
function updateFence(
  line: string,
  fence: { ch: string; len: number } | null,
): { ch: string; len: number } | null {
  const trimmed = line.replace(/^\s*(?:>\s?)*\s*/, "");
  if (!fence) {
    const open = /^(`{3,}|~{3,})/.exec(trimmed);
    return open ? { ch: open[1]![0]!, len: open[1]!.length } : null;
  }
  const close = new RegExp("^" + fence.ch + "{" + fence.len + ",}\\s*$");
  return close.test(trimmed) ? null : fence;
}

export function encodeCallouts(md: string): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  const headerRe =
    /^(\s*(?:>\s?)+)\[!(WARNING|NOTE|INFO|IMPORTANT|QUESTION|TIP|CAUTION|ALARM)\](?:\s+(.*))?$/i;
  let fence: { ch: string; len: number } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const nextFence = updateFence(line, fence);
    if (fence || nextFence) {
      fence = nextFence;
      out.push(line);
      continue;
    }
    const m = headerRe.exec(line);
    if (!m) {
      out.push(line);
      continue;
    }
    const prefix = m[1]!;
    const kind = calloutKindFromTag(m[2]!);
    if (!kind) {
      out.push(line);
      continue;
    }
    const rest = (m[3] ?? "").trim();
    const blankPrefix = prefix.replace(/\s+$/, "");
    out.push(prefix + calloutMarker(kind));
    if (rest) {
      out.push(blankPrefix);
      out.push(prefix + rest);
    } else {
      const next = lines[i + 1];
      if (next !== undefined && /^\s*>/.test(next)) {
        if (!/^\s*(?:>\s*)+$/.test(next)) {
          out.push(blankPrefix);
        }
      }
    }
  }
  return out.join("\n");
}

/**
 * Restores internal callout markers serialized by Milkdown back into canonical `> [!TAG]` syntax.
 */
export function decodeCallouts(md: string): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  const markerRe = /^(\s*(?:>\s?)+)WHIMSYCALLOUT_(WARNING|INFO|QUESTION|TIP|ALARM)\s*$/;
  let fence: { ch: string; len: number } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const nextFence = updateFence(line, fence);
    if (fence || nextFence) {
      fence = nextFence;
      out.push(line);
      continue;
    }
    const m = markerRe.exec(line);
    if (!m) {
      out.push(line);
      continue;
    }
    const prefix = m[1]!;
    const kind = m[2]!.toLowerCase() as CalloutKind;
    const tag = CALLOUT_META[kind].tag;
    out.push(prefix + "[!" + tag + "]");
    const next = lines[i + 1];
    if (next !== undefined && /^\s*(?:>\s*)+$/.test(next)) {
      i++;
    }
  }
  return out.join("\n").replace(/\n+$/, "");
}

/**
 * Detects whether a plain-text string looks like Markdown (headings, lists, checklists, quotes,
 * callouts, links, or inline emphasis) so pasting plain Markdown converts it into rich blocks.
 */
export function looksLikeMarkdown(text: string): boolean {
  const t = text.replace(/\r\n?/g, "\n");
  return (
    /^#{1,6}\s+\S/m.test(t) ||
    /^\s*[-*+]\s+(\[[ xX]\]\s+)?\S/m.test(t) ||
    /^\s*\d+[.)]\s+\S/m.test(t) ||
    /^\s*>\s+\S/m.test(t) ||
    /\[[^\]]+\]\(https?:\/\/[^)]+\)/.test(t) ||
    /(\*\*|__)[^*_\n]+\1/.test(t) ||
    /~~[^~\n]+~~/.test(t) ||
    /`[^`\n]+`/.test(t)
  );
}

/** Normalizes serialized Markdown for stable equality checks and storage. */
export function normalizeNoteMarkdown(md: string): string {
  return md.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
}
