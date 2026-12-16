import { ICON_PATHS } from "./icon-data";
import type { IconVariant, Rect } from "./types";

export interface IconCategory {
  id: string;
  label: string;
  icons: string[];
}

const cat = (id: string, label: string, icons: string): IconCategory => ({
  id,
  label,
  icons: icons.split(/\s+/).filter((n) => n in ICON_PATHS),
});

export const ICON_CATEGORIES: IconCategory[] = [
  cat(
    "general",
    "General",
    "check check-check x plus minus circle-check circle-x circle-plus circle-minus info circle-exclamation-point triangle-exclamation-point ban search settings menu ellipsis ellipsis-vertical star heart bookmark flag bell pin map-pin tag tags link link-horizontal external-link share-2 eye eye-off lock lock-open key shield zap flame lightbulb target trophy award gift rocket sparkles thumbs-up thumbs-down circle-question-mark",
  ),
  cat(
    "arrows",
    "Arrows",
    "arrow-up arrow-down arrow-left arrow-right arrow-up-right arrow-up-left arrow-down-right arrow-down-left chevron-up chevron-down chevron-left chevron-right chevrons-up-down move move-horizontal move-vertical refresh-cw refresh-ccw rotate-cw rotate-ccw repeat repeat-2 undo undo-2 redo redo-2 corner-down-right corner-up-right trending-up trending-down arrow-left-right arrow-up-down maximize minimize expand shrink",
  ),
  cat(
    "interface",
    "Interface",
    "house square-menu layout-grid layout-dashboard layout-list list list-checks list-ordered grid-2x2 grid-3x3 square-check square square-plus circle toggle-left toggle-right sliders-horizontal list-filter funnel calendar calendar-days clock timer hourglass inbox archive trash trash-off pencil pen pen-line pencil-line highlighter eraser scissors copy clipboard clipboard-check save download upload log-in log-out power loader circle-dashed",
  ),
  cat(
    "communication",
    "Communication",
    "mail mail-open send message-circle message-square messages-square message-circle-more phone phone-call phone-off video video-off mic mic-off at-sign megaphone rss bell-ring bell-off voicemail inbox forward reply",
  ),
  cat(
    "people",
    "People",
    "user user-round user-plus user-minus user-check user-x users users-round user-cog circle-user contact baby person face-slightly-smiling face-slightly-frowning face-neutral face-angry face-grinning hand handshake footprints",
  ),
  cat(
    "business",
    "Business and data",
    "briefcase building building-complex landmark factory store shopping-cart shopping-bag credit-card wallet banknote coins dollar-sign euro receipt chart-bar chart-line chart-pie chart-column chart-area presentation calculator percent scale ",
  ),
  cat(
    "files",
    "Files and media",
    "file file-text file-plus file-check file-x files folder folder-open folder-plus notebook notebook-pen book book-open library newspaper image images camera film list-music keyboard-music play pause square-pause skip-forward skip-back volume volume-1 volume-2 volume-x headphones printer paperclip",
  ),
  cat(
    "tech",
    "Tech",
    "monitor monitor-smartphone laptop tablet smartphone tablet-smartphone watch tv keyboard mouse hard-drive server database cloud cloud-upload cloud-download cloud-off wifi wifi-off bluetooth cpu terminal code code-xml bug git-branch git-commit-horizontal git-merge globe network router plug battery battery-charging qr-code scan bot brain-circuit",
  ),
  cat(
    "places",
    "Travel and places",
    "map map-pinned navigation compass route car bus train-front plane ship motorbike truck fuel traffic-cone luggage tent mountain mountain-snow tree-pine trees umbrella sun moon cloud-sun cloud-rain cloud-snow snowflake wind droplet waves-horizontal",
  ),
  cat(
    "objects",
    "Objects and shapes",
    "circle square triangle diamond pentagon hexagon octagon rectangle-horizontal rectangle-vertical shapes box package boxes puzzle component layers layers-2 hammer wrench screwdriver drill ruler scissors-line-dashed palette paintbrush brush pen-tool crop magnet pipette glasses key-round gem crown medal",
  ),
  cat(
    "food",
    "Food and life",
    "coffee cup-soda wine beer martini pizza sandwich salad soup apple carrot cherry grape banana cake cake-slice cookie candy ice-cream-cone egg milk beef fish croissant popcorn utensils utensils-crossed chef-hat dumbbell football volleyball",
  ),
];

export const ALL_ICON_NAMES: string[] = Object.keys(ICON_PATHS);

export function hasIcon(name: string): boolean {
  return name in ICON_PATHS;
}

/** Search all bundled icons by name; names starting with the query come first. */
export function searchIcons(query: string, limit = 300): string[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, "-");
  if (!q) return [];
  const words = q.split("-").filter(Boolean);
  // exact name first, then names starting with the query, then the rest; shorter names first
  const rank = (name: string) =>
    name === q ? 0 : name.startsWith(q) ? 1 : name.split("-").includes(words[0]!) ? 2 : 3;
  return ALL_ICON_NAMES.filter((name) => words.every((w) => name.includes(w)))
    .sort((a, b) => rank(a) - rank(b) || a.length - b.length || a.localeCompare(b))
    .slice(0, limit);
}

/** A sub-path is closed (fillable) when it ends with Z; circles and rects are generated closed. */
export const isClosedPath = (d: string) => /z\s*$/i.test(d);

/** Default look of a new icon (Whimsical's colour style, in the palette's blue). */
export const ICON_DEFAULT = { variant: "colour" as IconVariant, colour: "#2f80ed", size: 48 };

interface Prepared {
  paths: Path2D[];
  closed: boolean[];
  /** Open detail strokes that sit on top of a filled shape: drawn in white in the filled style. */
  onFill: boolean[];
}
const cache = new Map<string, Prepared>();
let probe: CanvasRenderingContext2D | null | undefined;

function startOf(d: string): [number, number] {
  const m = d.match(/^[Mm]\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/);
  return m ? [Number(m[1]), Number(m[2])] : [-1, -1];
}

function prepare(name: string): Prepared {
  let p = cache.get(name);
  if (p) return p;
  const ds = ICON_PATHS[name] ?? [];
  const paths = ds.map((d) => new Path2D(d));
  const closed = ds.map(isClosedPath);
  if (probe === undefined)
    probe = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  const onFill = ds.map((d, i) => {
    if (closed[i] || !probe) return false;
    const [x, y] = startOf(d);
    return paths.some((q, j) => j !== i && closed[j] && probe!.isPointInPath(q, x, y));
  });
  p = { paths, closed, onFill };
  cache.set(name, p);
  return p;
}

/**
 * Draws a Lucide icon (24x24 viewBox) into rect r, square and centred.
 * - outline: strokes only;
 * - colour: closed parts tinted with a light wash of the colour, then stroked (two-tone, like
 *   Whimsical's colour icons);
 * - filled: closed parts filled solid; details lying on them are drawn in white.
 */
export function drawIcon(
  ctx: CanvasRenderingContext2D,
  name: string,
  r: Rect,
  colour: string,
  variant: IconVariant,
) {
  const { paths, closed, onFill } = prepare(name);
  if (!paths.length) return;
  const size = Math.min(r.w, r.h);
  const s = size / 24;
  ctx.save();
  ctx.translate(r.x + (r.w - size) / 2, r.y + (r.h - size) / 2);
  ctx.scale(s, s);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (variant !== "outline") {
    ctx.fillStyle = colour;
    const a = ctx.globalAlpha;
    if (variant === "colour") ctx.globalAlpha = a * 0.28;
    paths.forEach((p, i) => closed[i] && ctx.fill(p));
    ctx.globalAlpha = a;
  }
  paths.forEach((p, i) => {
    ctx.strokeStyle = variant === "filled" && onFill[i] ? "#ffffff" : colour;
    ctx.stroke(p);
  });
  ctx.restore();
}

/** Path data for the picker grid (rendered as inline SVG paths). */
export function iconPaths(name: string): { d: string; closed: boolean }[] {
  return (ICON_PATHS[name] ?? []).map((d) => ({ d, closed: isClosedPath(d) }));
}

/** "circle-check" → "Circle check" */
export const iconLabel = (name: string) => (name.charAt(0).toUpperCase() + name.slice(1)).replace(/-/g, " ");
