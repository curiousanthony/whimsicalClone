/**
 * Mode-aware keyboard layer. Shortcuts match the CHARACTER the key types (AZERTY decision, spec §1.11):
 * - letters match by letter (as Whimsical does), case-insensitively; Shift is significant (⌘Z vs ⌘⇧Z);
 * - non-letter characters ("=", "-", "0", "1", ".", "[", "]", "/") match `KeyboardEvent.key`, and Shift/⌥
 *   are ignored when comparing, because on AZERTY you often need them just to type the character
 *   (e.g. "0" is ⇧à, "]" is ⌥⇧)).
 * "mod" means ⌘ on macOS and Ctrl elsewhere (so the web build and CI on Linux behave the same).
 */
import { digitOf } from "./digits";

export type BoardMode = "diagram" | "wireframe" | "drawing";

export interface KeyInput {
  key: string;
  code?: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  repeat?: boolean;
}

export interface Binding {
  id: string;
  /** A single character ("r", "=", "]"), or a named key ("Escape", "Enter", "Backspace", "ArrowLeft", " "). */
  key: string;
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
  /** Needs ⌃ as well as ⌘ on a Mac (⌃⌘[ / ⌃⌘]); elsewhere Ctrl+Alt. */
  ctrl?: boolean;
  /** Modes where this binding is active; all modes when omitted. */
  modes?: BoardMode[];
  /** Extra guard, e.g. "only when something is selected". */
  when?: () => boolean;
  allowRepeat?: boolean;
  run: (e: KeyInput) => void;
  label?: string;
  /** Not a documented Whimsical shortcut: our own convention (marked "ours" in the shortcut sheet). */
  ours?: boolean;
}

const NAMED = new Set([
  "Escape",
  "Enter",
  "Backspace",
  "Delete",
  "Tab",
  "F2",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  " ",
]);

function isLetter(ch: string): boolean {
  return ch.length === 1 && ch.toLowerCase() !== ch.toUpperCase();
}

/** Letter typed for this event; with ⌥ held macOS produces a symbol, so fall back to the physical code. */
function letterOf(e: KeyInput): string | null {
  if (e.key.length === 1 && isLetter(e.key)) return e.key.toLowerCase();
  if (e.code && /^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
  return null;
}

export function isModPressed(e: Pick<KeyInput, "metaKey" | "ctrlKey">, mac: boolean): boolean {
  return mac ? e.metaKey : e.ctrlKey;
}

export function matches(b: Binding, e: KeyInput, mode: BoardMode, mac: boolean): boolean {
  if (b.modes && !b.modes.includes(mode)) return false;
  if (e.repeat && !b.allowRepeat) return false;
  const mod = isModPressed(e, mac);
  if (!!b.mod !== mod) return false;
  if (b.ctrl) {
    if (mac ? !e.ctrlKey : !e.altKey) return false;
    return e.key === b.key || (e.code !== undefined && codeChar(e.code) === b.key);
  }
  // the other platform modifier must not be held (e.g. Ctrl on a Mac)
  if (mac ? e.ctrlKey : e.metaKey) return false;
  if (NAMED.has(b.key)) {
    if (e.key !== b.key) return false;
    return !!b.shift === e.shiftKey && !!b.alt === e.altKey;
  }
  if (isLetter(b.key)) {
    if (letterOf(e) !== b.key.toLowerCase()) return false;
    return !!b.shift === e.shiftKey && !!b.alt === e.altKey;
  }
  // digit shortcuts (zoom 0 / 1 / 2): the typed digit, or the physical top-row key, so French
  // AZERTY's unshifted à & é work like 0 / 1 / 2 (same rule as the frame picker)
  if (/^[0-9]$/.test(b.key) && (e.key === b.key || (!e.shiftKey && digitOf(e) === Number(b.key))))
    return true;
  // non-letter character: compare the character typed, ignore Shift/⌥ needed to produce it
  return e.key === b.key;
}

function codeChar(code: string): string | null {
  return code === "BracketLeft" ? "[" : code === "BracketRight" ? "]" : null;
}

export class Keymap {
  private bindings: Binding[] = [];

  register(...bs: Binding[]): () => void {
    this.bindings.push(...bs);
    return () => {
      this.bindings = this.bindings.filter((b) => !bs.includes(b));
    };
  }

  /** Returns the binding that handled the event, if any. Later registrations win over earlier ones. */
  handle(e: KeyInput, mode: BoardMode, mac: boolean): Binding | null {
    for (let i = this.bindings.length - 1; i >= 0; i--) {
      const b = this.bindings[i]!;
      if (!matches(b, e, mode, mac)) continue;
      if (b.when && !b.when()) continue;
      b.run(e);
      return b;
    }
    return null;
  }

  list(): readonly Binding[] {
    return this.bindings;
  }
}

/** True when the event target is a text field, so canvas shortcuts must not fire. */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!t || typeof (t as HTMLElement).tagName !== "string") return false;
  const el = t as HTMLElement;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;
}
