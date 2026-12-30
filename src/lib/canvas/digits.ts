/**
 * Digit shortcuts by physical key as well as by typed character.
 *
 * On French AZERTY the top row types & é " ' ( - è _ ç à when unshifted, and the digits only with
 * Shift. Whimsical still lets the unshifted keys pick frames (1–7), so a digit shortcut accepts:
 * - the digit typed (`event.key` "1"…"9", any layout, with or without Shift),
 * - the physical top-row / numpad key (`event.code` Digit1…Digit9, Numpad1…Numpad9),
 * - the unshifted French AZERTY characters of that row.
 */
const AZERTY_TOP_ROW = ["&", "é", '"', "'", "(", "-", "è", "_", "ç", "à"];

export function digitOf(e: {
  key: string;
  code?: string;
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
}): number | null {
  if (e.altKey || e.metaKey || e.ctrlKey) return null;
  if (/^[0-9]$/.test(e.key)) return Number(e.key);
  const m = e.code ? /^(?:Digit|Numpad)([0-9])$/.exec(e.code) : null;
  if (m) return Number(m[1]);
  // without a code (or an unknown one), fall back to the AZERTY unshifted character
  if (!e.code) {
    const i = AZERTY_TOP_ROW.indexOf(e.key);
    if (i >= 0) return i === 9 ? 0 : i + 1;
  }
  return null;
}
