import { describe, expect, it } from "vitest";
import { selectionFilterCount, selectionFilterSections } from "../src/lib/canvas/selectionFilter";
import type { BoardElement } from "../src/lib/canvas/types";

const base = { x: 0, y: 0, w: 100, h: 60, rotation: 0 as const, locked: false };
const shape = (id: string, stroke: string, groupIds: string[] = []): BoardElement =>
  ({
    ...base,
    id,
    type: "shape",
    shape: "rect",
    radius: 4,
    text: "",
    font: { size: 14, bold: false, align: "center" },
    groupIds,
    style: { fill: "#ffffff", stroke, strokeStyle: "solid", strokeWidth: 2, opacity: 1 },
  }) as BoardElement;
const connector = (id: string): BoardElement =>
  ({
    ...base,
    id,
    type: "connector",
    groupIds: [],
    style: { fill: "none", stroke: "#c4cfda", strokeStyle: "solid", strokeWidth: 2, opacity: 1 },
    start: { id: null, side: null, x: 0, y: 0 },
    end: { id: null, side: null, x: 10, y: 10 },
    routing: "elbow",
    arrowStart: "none",
    arrowEnd: "arrow",
    text: "",
    points: [],
  }) as BoardElement;

describe("Filter selection", () => {
  it("lists type, shape and colour sections with counts for a mixed selection", () => {
    const sel = [
      shape("a", "#c4cfda"),
      shape("b", "#2987d7"),
      shape("c", "#2987d7"),
      connector("k1"),
      connector("k2"),
    ];
    const sections = selectionFilterSections(sel);
    expect(sections.map((s) => s.title)).toEqual(["Filter by type", "Filter by shape", "Filter by color"]);
    expect(sections[0]!.entries.map((e) => [e.label, e.count])).toEqual([
      ["Shape", 3],
      ["Connector", 2],
    ]);
    expect(sections[1]!.entries.map((e) => [e.label, e.count])).toEqual([["Rectangle", 3]]);
    expect(sections[0]!.entries[1]!.ids).toEqual(["k1", "k2"]);
    expect(selectionFilterCount(sel)).toBe(5);
  });

  it("lists Group and counts the group itself, as in Whimsical", () => {
    const sel = [shape("a", "#4d5d6c", ["g"]), shape("b", "#2987d7", ["g"]), shape("c", "#2987d7", ["g"])];
    const sections = selectionFilterSections(sel);
    expect(sections[0]!.entries.map((e) => [e.label, e.count])).toEqual([
      ["Shape", 3],
      ["Group", 1],
    ]);
    expect(sections[0]!.entries[1]!.ids).toEqual(["a", "b", "c"]);
    expect(selectionFilterCount(sel)).toBe(4);
  });
});
