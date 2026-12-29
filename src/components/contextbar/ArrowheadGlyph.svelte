<script lang="ts">
  import type { Arrowhead } from "../../lib/canvas/types";

  let {
    kind,
    direction = "right",
    size = 18,
  }: {
    kind: Arrowhead;
    direction?: "left" | "right";
    size?: number;
  } = $props();

  const effective = $derived(kind === "none" || kind === "triangle" ? "arrow" : kind);
</script>

<svg
  viewBox="0 0 20 16"
  width={size}
  height={Math.round((size * 16) / 20)}
  aria-hidden="true"
  style:transform={direction === "left" ? "scaleX(-1)" : undefined}
  class="ah-glyph"
>
  {#if effective === "zero-or-one"}
    <path d="M2 8h3M12 8h6M15 3.5v9" />
    <circle cx="8.5" cy="8" r="3.2" />
  {:else if effective === "one"}
    <path d="M2 8h16M12 3.5v9M16 3.5v9" />
  {:else if effective === "zero-or-many"}
    <path d="M2 8h3M12 8h6M13 8c1.5-2.5 3.5-4 5-4.5M13 8c1.5 2.5 3.5 4 5 4.5" />
    <circle cx="8.5" cy="8" r="3.2" />
  {:else if effective === "one-or-many"}
    <path d="M2 8h16M10.5 3.5v9M13 8c1.5-2.5 3.5-4 5-4.5M13 8c1.5 2.5 3.5 4 5 4.5" />
  {:else if effective === "arrow"}
    <path d="M2 8h10" />
    <path d="M11.5 4.2 17.2 8 11.5 11.8Z" stroke-linejoin="round" />
  {:else if effective === "circle"}
    <path d="M2 8h9" />
    <circle cx="14.2" cy="8" r="3.3" />
  {:else if effective === "diamond"}
    <path d="M2 8h7.5" />
    <path d="M9.5 8 13.8 4 18 8 13.8 12Z" stroke-linejoin="round" />
  {:else if effective === "fork"}
    <path d="M2 8h9" />
    <path d="M11 8 17.5 4.2v7.6Z" stroke-linejoin="round" />
  {/if}
</svg>

<style>
  .ah-glyph {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.65;
    stroke-linecap: round;
    stroke-linejoin: round;
    display: block;
  }
</style>
