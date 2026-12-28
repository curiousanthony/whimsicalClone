import pen from "../../assets/cursors/pen.svg?raw";
import marker from "../../assets/cursors/marker.svg?raw";
import eraser from "../../assets/cursors/eraser.svg?raw";
import lasso from "../../assets/cursors/lasso.svg?raw";

/**
 * Drawing-mode cursors copied from live Whimsical (cursor-freehand-*.svg): dark slate #293845 with a
 * 1px white outline and a soft shadow, inside a 40×40 box. The system cursor is never hidden, and
 * `crosshair` is the fallback if a custom cursor can't be loaded.
 */
const css = (svg: string, x: number, y: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, " ").trim())}") ${x} ${y}, crosshair`;

export const DRAW_CURSORS = {
  marker: css(pen, 2, 20),
  highlighter: css(marker, 2, 20),
  eraser: css(eraser, 14, 14),
  lasso: css(lasso, 2, 22),
} as const;
