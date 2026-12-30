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
 *
 * Tracks fenced code across lines, aware of the blockquote and list containers the fence opened in.
 * A fence opened inside a list item is closed by its indented closer, and a line that leaves the
 * container (drops the `>` prefix, or is indented less than the list content) ends the fence.
 * A backtick opener whose info string contains a backtick is inline code, not a fence.
 */
interface Fence {
  ch: string;
  len: number;
  /** The opening fence sat inside a blockquote. */
  quote: boolean;
  /** Column where the content of the innermost list item starts, or null outside lists. */
  listIndent: number | null;
}

interface ContainerScan {
  content: string;
  quote: boolean;
  listIndent: number | null;
}

function expandLeadingTabs(line: string): string {
  let out = "";
  let i = 0;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === " ") out += " ";
    else if (c === "\t") out += " ".repeat(4 - (out.length % 4));
    else break;
  }
  return out + line.slice(i);
}

const QUOTE_RE = /^( {0,3})> ?/;
const LIST_RE = /^( {0,3})([-*+]|\d{1,9}[.)])(?:( {1,4})|(?=[ \t]*$))/;

/** Removes blockquote and list markers, in any nesting, and records which containers were seen. */
function scanContainers(line: string): ContainerScan {
  let s = expandLeadingTabs(line);
  let quote = false;
  let listIndent: number | null = null;
  for (;;) {
    const q = QUOTE_RE.exec(s);
    if (q) {
      quote = true;
      s = s.slice(q[0].length);
      continue;
    }
    const l = LIST_RE.exec(s);
    if (l) {
      const spaces = l[3] ? l[3].length : 1;
      listIndent = (listIndent ?? 0) + l[1]!.length + l[2]!.length + spaces;
      s = s.slice(l[0].length);
      continue;
    }
    return { content: s, quote, listIndent };
  }
}

function fenceOpener(content: string): { ch: string; len: number } | null {
  const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(content);
  if (!open) return null;
  const marker = open[1]!;
  if (marker[0] === "`" && open[2]!.includes("`")) return null;
  return { ch: marker[0]!, len: marker.length };
}

function isCloser(content: string, fence: Fence): boolean {
  return new RegExp("^ {0,3}" + fence.ch + "{" + fence.len + ",}[ \\t]*$").test(content);
}

/**
 * Advances the fence state for one line.
 * `code` is true when the line belongs to a fenced code block (opener, content or closer).
 * When a line leaves the fence's container, the fence ends and the line is read again from scratch.
 */
function updateFence(line: string, fence: Fence | null): { fence: Fence | null; code: boolean } {
  if (!fence) {
    const scan = scanContainers(line);
    const open = fenceOpener(scan.content);
    if (!open) return { fence: null, code: false };
    return {
      fence: { ...open, quote: scan.quote, listIndent: scan.listIndent },
      code: true,
    };
  }

  let s = expandLeadingTabs(line);
  const blank = s.trim() === "";

  if (fence.quote && !blank) {
    if (QUOTE_RE.test(s)) {
      // Blockquote outside any list: every quoted line repeats the `>` prefix.
      s = stripQuotesOnly(s);
    } else {
      // Blockquote inside a list item: the `>` follows the list indentation.
      const indent = /^ */.exec(s)![0].length;
      const rest = s.slice(indent);
      if (fence.listIndent === null || indent < fence.listIndent || !QUOTE_RE.test(rest)) {
        return updateFence(line, null);
      }
    }
  } else if (fence.quote && blank) {
    // An empty line ends a blockquote, and with it the fence.
    return updateFence(line, null);
  }

  if (fence.listIndent !== null && !blank) {
    const indent = /^ */.exec(s)![0].length;
    if (indent < fence.listIndent) return updateFence(line, null);
    s = s.slice(fence.listIndent);
  }
  // A blockquote nested inside the list item repeats its `>` after the list indentation.
  if (fence.quote) s = stripQuotesOnly(s);

  if (isCloser(s, fence)) return { fence: null, code: true };
  return { fence, code: true };
}

function stripQuotesOnly(line: string): string {
  let s = line;
  for (;;) {
    const q = QUOTE_RE.exec(s);
    if (!q) return s;
    s = s.slice(q[0].length);
  }
}

export function encodeCallouts(md: string): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  const headerRe =
    /^(\s*(?:>\s?)+)\[!(WARNING|NOTE|INFO|IMPORTANT|QUESTION|TIP|CAUTION|ALARM)\](?:\s+(.*))?$/i;
  let fence: Fence | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const step = updateFence(line, fence);
    fence = step.fence;
    if (step.code) {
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
  let fence: Fence | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const step = updateFence(line, fence);
    fence = step.fence;
    if (step.code) {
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
