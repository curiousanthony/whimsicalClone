<script lang="ts">
  /** Whimsical's align / distribute glyphs for the multi-selection bar: filled rounded bars. */
  export type AlignIconName = "left" | "center" | "right" | "top" | "middle" | "bottom" | "dist-h" | "dist-v";

  let { name, size = 20 }: { name: AlignIconName; size?: number } = $props();

  // [x, y, w, h] on a 20×20 grid
  const GLYPHS: Record<AlignIconName, [number, number, number, number][]> = {
    left: [
      [3, 2.5, 1.6, 15],
      [6.4, 5.6, 10.2, 3.2],
      [6.4, 11.2, 6, 3.2],
    ],
    center: [
      [9.2, 2.5, 1.6, 15],
      [4.6, 5.6, 10.8, 3.2],
      [6.6, 11.2, 6.8, 3.2],
    ],
    right: [
      [15.4, 2.5, 1.6, 15],
      [3.4, 5.6, 10.2, 3.2],
      [7.6, 11.2, 6, 3.2],
    ],
    top: [
      [2.5, 3, 15, 1.6],
      [5.6, 6.4, 3.2, 10.2],
      [11.2, 6.4, 3.2, 6],
    ],
    middle: [
      [2.5, 9.2, 15, 1.6],
      [5.6, 6.6, 3.2, 6.8],
      [11.2, 4.6, 3.2, 10.8],
    ],
    bottom: [
      [2.5, 15.4, 15, 1.6],
      [5.6, 3.4, 3.2, 10.2],
      [11.2, 7.6, 3.2, 6],
    ],
    "dist-h": [
      [3, 2.8, 1.6, 14.4],
      [9.2, 5.6, 1.6, 8.8],
      [15.4, 2.8, 1.6, 14.4],
    ],
    "dist-v": [
      [5.6, 3.2, 8.8, 1.6],
      [2.8, 9.2, 14.4, 1.6],
      [5.6, 15.2, 8.8, 1.6],
    ],
  };
  const rects = $derived(GLYPHS[name]);
</script>

<svg class="align-icon" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
  {#each rects as [x, y, w, h], i (i)}
    <rect {x} {y} width={w} height={h} rx="0.6" />
  {/each}
</svg>

<style>
  .align-icon {
    display: block;
    fill: currentColor;
    stroke: none;
  }
</style>
