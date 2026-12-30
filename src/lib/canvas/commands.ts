/**
 * ⌘K command menu and shortcut sheet data: every keyboard binding with a label, plus the actions that
 * have no shortcut (wrap in section, snap to grid, tidy up...). One source, so both always agree.
 */
import type { Editor } from "./editor";
import type { Binding } from "./keyboard";
import { snapToGrid, tidyUp, wrapInSection } from "./arrange";

export interface Command {
  id: string;
  label: string;
  group: string;
  /** Display form of the shortcut, e.g. "⌘⇧Z" or "Ctrl+Shift+Z"; empty when there is none. */
  keys: string;
  ours: boolean;
  enabled: () => boolean;
  run: () => void;
}

const NAMES: Record<string, string> = {
  Escape: "Esc",
  Enter: "↩",
  Backspace: "⌫",
  Delete: "⌦",
  Tab: "⇥",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  " ": "Space",
};

export function formatBinding(
  b: Pick<Binding, "key" | "mod" | "shift" | "alt" | "ctrl">,
  mac: boolean,
): string {
  const key = NAMES[b.key] ?? (b.key.length === 1 ? b.key.toUpperCase() : b.key);
  if (mac) return (b.ctrl ? "⌃" : "") + (b.alt ? "⌥" : "") + (b.shift ? "⇧" : "") + (b.mod ? "⌘" : "") + key;
  const parts: string[] = [];
  if (b.mod) parts.push("Ctrl");
  if (b.ctrl) parts.push("Alt");
  if (b.alt) parts.push("Alt");
  if (b.shift) parts.push("Shift");
  parts.push(NAMES[b.key] ?? (b.key.length === 1 ? b.key.toUpperCase() : b.key));
  return parts.join("+");
}

const GROUPS: [string, RegExp][] = [
  ["Board", /command menu|search boards|keyboard shortcuts/i],
  ["Mind map", /child|sibling|parent|indent|collapse|node|between nodes/i],
  ["Drawing", /marker|highlighter|eraser|selector|drawing/i],
  ["Align", /align|distribute/i],
  ["Arrange", /front|back|forward|backward|group|lock|section|grid|tidy/i],
  ["View", /zoom/i],
  [
    "Edit",
    /undo|redo|copy|cut|paste|duplicate|delete|select all|style|link|add \/ open note|edit text|deselect/i,
  ],
];
const groupOf = (label: string) => GROUPS.find(([, re]) => re.test(label))?.[0] ?? "Tools";

export function buildCommands(editor: Editor): Command[] {
  const seen = new Map<string, Command>();
  for (const b of editor.keymap.list()) {
    if (!b.label || b.label === "Exit mode" || b.label === "Quick add" || b.label === "Move between nodes")
      continue;
    const prev = seen.get(b.label);
    const keys = formatBinding(b, editor.mac);
    if (prev) {
      // the same action on two keys (e.g. ⌫ and ⌦): list the first, keep the menu short
      continue;
    }
    seen.set(b.label, {
      id: b.id,
      label: b.label.charAt(0).toUpperCase() + b.label.slice(1),
      group: groupOf(b.label),
      keys,
      ours: !!b.ours,
      enabled: () => (!b.modes || b.modes.includes(editor.mode)) && (!b.when || b.when()),
      run: () => b.run({ key: b.key, metaKey: false, ctrlKey: false, shiftKey: !!b.shift, altKey: !!b.alt }),
    });
  }
  const has = () => editor.scene.selection.size > 0;
  const extra: Command[] = [
    {
      id: "wrap",
      label: "Wrap in section",
      group: "Arrange",
      keys: "",
      ours: false,
      enabled: has,
      run: () => wrapInSection(editor),
    },
    {
      id: "snap",
      label: "Snap to grid",
      group: "Arrange",
      keys: "",
      ours: false,
      enabled: has,
      run: () => snapToGrid(editor),
    },
    {
      id: "tidy",
      label: "Tidy up flowchart (Layout)",
      group: "Arrange",
      keys: "",
      ours: false,
      enabled: () => editor.mode !== "drawing",
      run: () => void tidyUp(editor),
    },
  ];
  return [...seen.values(), ...extra];
}

/** Fuzzy-ish match: every word of the query appears in the label (or group), label-start matches first. */
export function filterCommands(list: Command[], q: string): Command[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  const hay = (c: Command) => (c.label + " " + c.group).toLowerCase();
  return list
    .filter((c) => words.every((w) => hay(c).includes(w)))
    .sort(
      (a, b) =>
        Number(!a.label.toLowerCase().startsWith(words[0]!)) -
        Number(!b.label.toLowerCase().startsWith(words[0]!)),
    );
}
