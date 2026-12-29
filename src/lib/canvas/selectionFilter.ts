/**
 * Whimsical's "Filter selection" menu on the multi-selection bar: sections of
 * type / shape / colour entries with counts. Clicking an entry narrows the selection to it.
 */
import type { BoardElement, ElementId } from "./types";
import { WHIMSICAL_COLORS, shapeColorHexOf } from "./style";

export interface FilterEntry {
  id: string;
  label: string;
  count: number;
  ids: ElementId[];
  /** Colour entries show a dot in this colour. */
  swatch?: string;
  /** Icon hint for the row. */
  icon: "shape" | "connector" | "group" | "wire" | "other" | "colour";
}

export interface FilterSection {
  title: string;
  entries: FilterEntry[];
}

const TYPE_LABELS: Record<string, string> = {
  shape: "Shape",
  connector: "Connector",
  sticky: "Sticky note",
  text: "Text",
  section: "Section",
  frame: "Frame",
  icon: "Icon",
  stroke: "Drawing",
  mindnode: "Mind map node",
};

const WIRE_LABELS: Record<string, string> = {
  button: "Button",
  input: "Input",
  checkbox: "Checkbox",
  radio: "Radio",
  switch: "Switch",
  avatar: "Avatar",
  image: "Image",
  line: "Line",
  annotation: "Annotation",
  link: "Link",
  cross: "Image placeholder",
  dropdown: "Dropdown",
  tabs: "Tabs",
  tabs_mobile: "Tabs",
  "tabs-mobile": "Tabs",
  "tabs-vertical": "Tabs",
  textarea: "Text area",
  slider: "Slider",
  progress: "Progress",
  table: "Table",
};

const SHAPE_LABELS: Record<string, string> = {
  rect: "Rectangle",
  pill: "Pill",
  oval: "Oval",
  diamond: "Diamond",
  parallelogram: "Parallelogram",
  "parallelogram-flipped": "Parallelogram",
  trapezoid: "Trapezoid",
  triangle: "Triangle",
  hexagon: "Hexagon",
  cylinder: "Cylinder",
  bracket: "Bracket",
  cloud: "Cloud",
  star: "Star",
};

function typeKey(e: BoardElement): string {
  return e.type === "wire" ? "wire:" + e.kind : e.type;
}

function typeLabel(e: BoardElement): string {
  if (e.type === "wire") return WIRE_LABELS[e.kind] ?? "Component";
  return TYPE_LABELS[e.type] ?? e.type;
}

function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The colour Whimsical would name for this element, with the swatch to show. */
export function elementColour(e: BoardElement): { name: string; hex: string } {
  let hex: string;
  if (e.type === "shape") hex = shapeColorHexOf(e.style);
  else if (e.type === "mindnode") hex = e.colour;
  else if (e.type === "wire")
    hex = e.style.stroke && e.style.stroke.toLowerCase() !== "#b4bfca" ? e.style.stroke : "#4d5d6c";
  else if (e.type === "sticky") hex = e.style.fill;
  else hex = e.style.stroke && e.style.stroke !== "none" ? e.style.stroke : e.style.fill;
  const c = rgb(hex);
  if (!c) return { name: "Gray", hex };
  let best = WHIMSICAL_COLORS[0]!;
  let bestD = Infinity;
  for (const w of WHIMSICAL_COLORS) {
    const wc = rgb(w.hex);
    if (!wc) continue;
    const d = (wc[0] - c[0]) ** 2 + (wc[1] - c[1]) ** 2 + (wc[2] - c[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return { name: best.name, hex };
}

function outerGroups(sel: BoardElement[]): Map<string, ElementId[]> {
  const groups = new Map<string, ElementId[]>();
  for (const e of sel) {
    const g = e.groupIds[e.groupIds.length - 1];
    if (!g) continue;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(e.id);
  }
  return groups;
}

/** Number shown on the Filter selection button: selected elements, plus one per group among them. */
export function selectionFilterCount(sel: BoardElement[]): number {
  return sel.length + outerGroups(sel).size;
}

export function selectionFilterSections(sel: BoardElement[]): FilterSection[] {
  const sections: FilterSection[] = [];

  const types = new Map<string, FilterEntry>();
  for (const e of sel) {
    const k = typeKey(e);
    if (!types.has(k))
      types.set(k, {
        id: "type:" + k,
        label: typeLabel(e),
        count: 0,
        ids: [],
        icon:
          e.type === "shape"
            ? "shape"
            : e.type === "connector"
              ? "connector"
              : e.type === "wire"
                ? "wire"
                : "other",
      });
    const t = types.get(k)!;
    t.count++;
    t.ids.push(e.id);
  }
  const typeEntries = [...types.values()];
  const groups = outerGroups(sel);
  if (groups.size) {
    typeEntries.push({
      id: "type:group",
      label: "Group",
      count: groups.size,
      ids: [...groups.values()].flat(),
      icon: "group",
    });
  }
  if (typeEntries.length) sections.push({ title: "Filter by type", entries: typeEntries });

  const shapes = new Map<string, FilterEntry>();
  for (const e of sel) {
    if (e.type !== "shape") continue;
    const label = SHAPE_LABELS[e.shape] ?? e.shape;
    if (!shapes.has(label))
      shapes.set(label, { id: "shape:" + label, label, count: 0, ids: [], icon: "shape" });
    const s = shapes.get(label)!;
    s.count++;
    s.ids.push(e.id);
  }
  if (shapes.size) sections.push({ title: "Filter by shape", entries: [...shapes.values()] });

  const colours = new Map<string, FilterEntry>();
  for (const e of sel) {
    const c = elementColour(e);
    if (!colours.has(c.name))
      colours.set(c.name, {
        id: "colour:" + c.name,
        label: c.name,
        count: 0,
        ids: [],
        swatch: c.hex,
        icon: "colour",
      });
    const k = colours.get(c.name)!;
    k.count++;
    k.ids.push(e.id);
  }
  if (colours.size) sections.push({ title: "Filter by color", entries: [...colours.values()] });

  return sections;
}
