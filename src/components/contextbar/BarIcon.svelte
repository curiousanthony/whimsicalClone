<script lang="ts">
  import { Bold, ChevronLeft, Copy, Hash, Minus, Plus } from "@lucide/svelte";
  import ToolIcon from "../toolbar/ToolIcon.svelte";

  export type BarIconName =
    | "text"
    | "shapes"
    | "icons"
    | "rotate"
    | "copy"
    | "minus"
    | "plus"
    | "back"
    | "hash"
    | "bold"
    | "fill"
    | "outline"
    | "dash"
    | "transparent"
    | "link"
    | "line"
    | "line-dash"
    | "line-fill"
    | "label"
    | "author"
    | "tabs-horizontal"
    | "tabs-vertical";

  let { name, size = 24 }: { name: BarIconName; size?: number } = $props();
  const sw = $derived((1.5 * 24) / size);

  // Whimsical's transparency checkerboard: four by four alternating squares.
  const darkSquares = $derived.by(() => {
    const out: { x: number; y: number; dim: boolean }[] = [];
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++)
        out.push({ x: 5 + col * 3.5, y: 5 + row * 3.5, dim: (row + col) % 2 === 1 });
    return out;
  });
</script>

{#if name === "text"}
  <ToolIcon icon="text" {size} />
{:else if name === "copy"}
  <Copy {size} strokeWidth={sw} />
{:else if name === "minus"}
  <Minus {size} strokeWidth={sw} />
{:else if name === "plus"}
  <Plus {size} strokeWidth={sw} />
{:else if name === "back"}
  <ChevronLeft {size} strokeWidth={sw} />
{:else if name === "bold"}
  <Bold size={20} strokeWidth={1.8} />
{:else if name === "hash"}
  <Hash {size} strokeWidth={sw} />
{:else}
  <svg class="bar-icon" viewBox="0 0 24 24" width={size} height={size} stroke-width={sw} aria-hidden="true">
    {#if name === "shapes"}
      <path d="M8.3 3.8 12 7.5 8.3 11.2 4.6 7.5Z" />
      <rect x="14.2" y="6.7" width="5.8" height="5.8" rx="0.7" />
      <circle cx="10.7" cy="17.2" r="3.1" />
    {:else if name === "icons"}
      <path
        d="M7.7 11.1 4.4 8.1C3.2 6.8 3.4 5 4.6 4.2c1.2-.7 2.3-.2 3.1.8.8-1 1.9-1.5 3.1-.8 1.2.8 1.4 2.6.2 3.9Z"
      />
      <path d="M14.8 13.9V5.7l5-1.3v8.2" />
      <ellipse cx="13.5" cy="14.2" rx="1.3" ry="1.2" />
      <ellipse cx="18.5" cy="12.9" rx="1.3" ry="1.2" />
      <path d="M7.3 14.6a3.1 3.1 0 1 0 3.8 4.3 2.6 2.6 0 0 1-3.8-4.3Z" />
    {:else if name === "rotate"}
      <path d="M19.2 12.8A7.2 7.2 0 1 1 12 7h7.2" />
      <path d="m16 3.8 3.2 3.2-3.2 3.2" />
    {:else if name === "fill"}
      <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none" />
    {:else if name === "outline"}
      <rect x="5.25" y="5.25" width="13.5" height="13.5" rx="1.8" />
    {:else if name === "dash"}
      <rect
        x="5.25"
        y="5.25"
        width="13.5"
        height="13.5"
        rx="1.2"
        stroke-dasharray="3.1 2.4"
        stroke-linecap="butt"
      />
    {:else if name === "transparent"}
      {#each darkSquares as q (q.x + "," + q.y)}
        <rect
          x={q.x}
          y={q.y}
          width="3.5"
          height="3.5"
          fill="currentColor"
          fill-opacity={q.dim ? 0.28 : 1}
          stroke="none"
        />
      {/each}
    {:else if name === "link"}
      <path d="M4 12c1.3-2 2.7-2 4 0s2.7 2 4 0 2.7-2 4 0 2.7 2 4 0" />
    {:else if name === "line"}
      <path d="M5.5 18.5 18.5 5.5" />
    {:else if name === "line-dash"}
      <path d="M5.5 18.5 8.4 15.6M10.6 13.4l2.9-2.9M15.6 8.4l2.9-2.9" />
    {:else if name === "line-fill"}
      <path class="thick" d="M6 18 18 6" />
    {:else if name === "label"}
      <path d="M4 4.5h7" />
      <rect x="3.5" y="9" width="17" height="10" rx="2" />
    {:else if name === "author"}
      <circle cx="9" cy="7" r="3" />
      <path d="M3.5 19c0-4 2.2-6.5 5.5-6.5 1.3 0 2.3.3 3.2 1" />
      <path d="m13.5 19 .7-3 4.7-4.7a1.4 1.4 0 0 1 2 2L16.2 18Z" />
    {:else if name === "tabs-horizontal"}
      <rect x="2.5" y="8" width="5" height="8" rx="1.2" />
      <g opacity="0.4">
        <rect x="9.5" y="8" width="5" height="8" rx="1.2" />
        <rect x="16.5" y="8" width="5" height="8" rx="1.2" />
      </g>
    {:else if name === "tabs-vertical"}
      <rect x="3.5" y="3.5" width="6" height="6" rx="1.2" />
      <path d="M13 6.5h7" />
      <g opacity="0.4">
        <rect x="3.5" y="14.5" width="6" height="6" rx="1.2" />
        <path d="M13 17.5h7" />
      </g>
    {/if}
  </svg>
{/if}

<style>
  .bar-icon {
    display: block;
    flex-shrink: 0;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .bar-icon .thick {
    stroke-width: 4.5;
  }
</style>
