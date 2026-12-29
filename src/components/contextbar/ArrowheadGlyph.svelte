<script lang="ts">
  import type { Arrowhead } from "../../lib/canvas/types";

  let {
    kind,
    direction = "right",
    size = 20,
  }: {
    kind: Arrowhead;
    direction?: "left" | "right";
    size?: number;
  } = $props();

  const effective = $derived(kind === "none" || kind === "triangle" ? "arrow" : kind);
</script>

<svg
  viewBox="0 0 20 20"
  width={size}
  height={size}
  aria-hidden="true"
  style:transform={direction === "left" ? "scaleX(-1)" : undefined}
  class="ah-glyph"
>
  {#if effective === "zero-or-one"}
    <path d="M2.6 10h2.6m8.6 0h3.6M13.8 5.6v8.8" />
    <circle cx="9.5" cy="10" r="4.3" />
  {:else if effective === "one"}
    <path d="M3.6 10h12.8M11.2 5.6v8.8m3.8-8.8v8.8" />
  {:else if effective === "zero-or-many"}
    <path d="M2.6 10h2.2m8.4 0h4.2m-4.2 0 4.2-4.4M13.2 10l4.2 4.4" />
    <circle cx="9.1" cy="10" r="4.3" />
  {:else if effective === "one-or-many"}
    <path d="M3.1 10h13.8M10.4 5.6v8.8m2.9-4.4 3.6-4.4m-3.6 4.4 3.6 4.4" />
  {:else if effective === "arrow"}
    <path d="M3.6 10h6.1" />
    <path d="m9.7 5.6 6.7 4.4-6.7 4.4Z" />
  {:else if effective === "circle"}
    <path d="M3.1 10h5.3" />
    <circle cx="12.7" cy="10" r="4.3" />
  {:else if effective === "diamond"}
    <path d="M2.6 10h5.9" />
    <path d="m8.5 10 4.45-5.3 4.45 5.3-4.45 5.3Z" />
  {:else if effective === "fork"}
    <path d="M3.6 10h6.4" />
    <path d="m10 10 6.4-4.4v8.8Z" />
  {/if}
</svg>

<style>
  .ah-glyph {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    display: block;
  }
  .ah-glyph path,
  .ah-glyph circle {
    vector-effect: non-scaling-stroke;
  }
</style>
