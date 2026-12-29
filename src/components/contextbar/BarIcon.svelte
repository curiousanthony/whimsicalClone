<script lang="ts">
  import { Bold, ChevronLeft, Hash, Minus, Plus } from "@lucide/svelte";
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
    | "tabs-vertical"
    | "italic"
    | "align-left"
    | "align-center"
    | "align-right"
    | "lorem"
    | "blocks"
    | "convert-text";

  let { name, size }: { name: BarIconName; size?: number } = $props();
  const uid = $props.id();
  const measured: Partial<Record<BarIconName, number>> = {
    text: 19.5,
    rotate: 24,
    shapes: 23,
    icons: 24,
    minus: 21,
    plus: 21,
    line: 21,
    "line-dash": 21,
    "line-fill": 23,
    bold: 19,
  };
  const px = $derived(size ?? measured[name] ?? 24);
  const sw = $derived((1.25 * 24) / px);

  // Whimsical's transparency checkerboard: four by four alternating squares.
  const darkSquares = $derived.by(() => {
    const out: { x: number; y: number; dim: boolean }[] = [];
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++)
        out.push({ x: 4 + col * 4, y: 4 + row * 4, dim: (row + col) % 2 === 1 });
    return out;
  });
</script>

{#if name === "text"}
  <ToolIcon icon="text" size={px} />
{:else if name === "minus"}
  <Minus size={px} strokeWidth={sw} />
{:else if name === "plus"}
  <Plus size={px} strokeWidth={sw} />
{:else if name === "back"}
  <ChevronLeft size={px} strokeWidth={sw} />
{:else if name === "bold"}
  <Bold size={px} strokeWidth={sw} />
{:else if name === "hash"}
  <Hash size={px} strokeWidth={sw} />
{:else}
  <svg class="bar-icon" viewBox="0 0 24 24" width={px} height={px} stroke-width={sw} aria-hidden="true">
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
      <path fill="none" d="M7.6 14.8a3.3 3.3 0 1 0 4.1 3 3.5 3.5 0 0 1-4.1-3Z" />
    {:else if name === "rotate"}
      <path
        d="M17.6 14.7c-.3 2.9-2.6 4.55-5.6 4.55-3.1 0-5.6-2.55-5.6-5.75 0-3.3 2.5-5.75 5.6-5.75 1.8 0 3 .15 4.4.65"
      />
      <path d="m13.9 4.75 2.5 3.65-3.85 2.6" />
    {:else if name === "copy"}
      <rect x="8.75" y="8.75" width="10.5" height="10.5" rx="2.2" />
      <path
        d="M15.25 8.75V6.95a2.2 2.2 0 0 0-2.2-2.2h-6.1a2.2 2.2 0 0 0-2.2 2.2v6.1a2.2 2.2 0 0 0 2.2 2.2h1.8"
      />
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
        fill="currentColor"
        fill-opacity="0.2"
        stroke-dasharray="3.1 2.4"
        stroke-linecap="butt"
      />
    {:else if name === "transparent"}
      <defs>
        <clipPath id={uid + "-checker"}>
          <rect x="4" y="4" width="16" height="16" rx="1.8" />
        </clipPath>
      </defs>
      <g clip-path={"url(#" + uid + "-checker)"}>
        {#each darkSquares as q (q.x + "," + q.y)}
          <rect
            x={q.x}
            y={q.y}
            width="4"
            height="4"
            fill="currentColor"
            fill-opacity={q.dim ? 0.34 : 0.82}
            stroke="none"
          />
        {/each}
      </g>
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
    {:else if name === "italic"}
      <path d="M10.5 5h6M7.5 19h6M13.5 5l-3 14" />
    {:else if name === "align-left"}
      <path d="M4 6h16M4 10h11M4 14h16M4 18h10" />
    {:else if name === "align-center"}
      <path d="M4 6h16M6.5 10h11M4 14h16M7 18h10" />
    {:else if name === "align-right"}
      <path d="M4 6h16M9 10h11M4 14h16M10 18h10" />
    {:else if name === "lorem"}
      <path
        d="M7.5 18c2.2 0 4.2-2.8 5.6-6.5 1-2.6 1.2-5.2-.1-5.8-1.4-.6-2.7 1.3-3.1 4.2-.5 3.6.5 8.1 3.8 8.1 1.4 0 2.5-.6 3.3-1.4"
      />
      <path d="M7 16.5c-1 .9-1.8 1.5-2.5 1.5" />
    {:else if name === "blocks"}
      <path d="M3.5 7h4.5M11.5 7h9M3.5 12h8.5M15.5 12h5M3.5 17h6.5M13.5 17h5" stroke-width="2.1" />
    {:else if name === "convert-text"}
      <path d="M3.5 12h6M7.5 9.5 10 12l-2.5 2.5" />
      <path d="M13 6.5h7.5M16.75 6.5v11.5" />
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
    stroke-width: 4;
  }
</style>
