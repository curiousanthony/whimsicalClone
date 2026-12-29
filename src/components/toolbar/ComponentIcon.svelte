<script lang="ts">
  let { kind }: { kind: string } = $props();
</script>

<svg
  class="comp-icon"
  data-comp-icon={kind}
  width="18"
  height="18"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if kind === "rect"}
    <rect x="3" y="6" width="18" height="12" rx="1.5" fill="currentColor" stroke="none" />
  {:else if kind === "button"}
    <rect x="3" y="7" width="18" height="10" rx="2" fill="currentColor" stroke="none" />
    <path d="M8 12h8" stroke="#2b3440" stroke-width="2" />
  {:else if kind === "link"}
    <path d="M4 13c2-2 4 2 6 0s4 2 6 0 3 1 4 0" />
  {:else if kind === "line"}
    <path d="M4 12h16" />
  {:else if kind === "annotation"}
    <path d="M4 5h16v11H9l-4 3v-3H4z" />
    <path d="M8 9h8M8 12h5" stroke-width="1.5" />
  {:else if kind === "cross"}
    <path d="M5 5l14 14M19 5L5 19" />
  {:else if kind === "image"}
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" fill="currentColor" stroke="none" />
    <path d="M21 15l-5-5L5 20" />
  {:else if kind === "input"}
    <rect x="3" y="7" width="18" height="10" rx="2" />
    <path d="M7 10v4" stroke-width="1.6" />
  {:else if kind === "avatar"}
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="9.5" r="2.8" />
    <path d="M6.8 18.2a6 6 0 0 1 10.4 0" />
  {:else if kind === "circle"}
    <circle cx="12" cy="12" r="8.5" />
  {:else if kind === "checkbox"}
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="M8.5 12.2l2.4 2.4 4.8-5.2" />
  {:else if kind === "radio"}
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
  {:else if kind === "dropdown"}
    <rect x="3" y="7" width="18" height="10" rx="2" />
    <path d="M15 11l2 2 2-2" />
  {:else if kind === "tabs"}
    <rect x="3" y="8" width="18" height="8" rx="1.5" />
    <path d="M9 8v8M15 8v8" />
  {:else if kind === "tabs-mobile"}
    <rect x="3" y="7" width="18" height="10" rx="1.5" />
    <path d="M9 7v10M15 7v10" />
    <circle cx="6" cy="10.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="10.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="18" cy="10.5" r="1" fill="currentColor" stroke="none" />
  {:else if kind === "tabs-vertical"}
    <path d="M4 6h5v12H4zM12 8h8M12 12h8M12 16h6" />
  {:else if kind === "textarea"}
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M16 17l3-3" stroke-width="1.5" />
  {:else if kind === "lorem"}
    <path
      d="M8 18c2.2 0 4.2-2.8 5.6-6.5 1-2.6 1.2-5.2-.1-5.8-1.4-.6-2.7 1.3-3.1 4.2-.5 3.6.5 8.1 3.8 8.1 1.4 0 2.5-.6 3.3-1.4"
    />
    <path d="M7.5 16.5c-1 .9-1.8 1.5-2.5 1.5" />
  {:else if kind === "block"}
    <path d="M3 7h6M11 7h10M3 12h11M16 12h5M3 17h8M13 17h5" stroke-width="2.2" />
  {:else if kind === "slider"}
    <path d="M3 12h6M15 12h6" />
    <circle cx="12" cy="12" r="3" />
  {:else if kind === "progress"}
    <path d="M3 12h10" stroke-width="3" />
    <path d="M14 12h7" stroke-opacity="0.45" stroke-width="2" />
  {:else if kind === "overlay"}
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <g fill="currentColor" stroke="none">
      <rect x="4" y="4" width="4" height="4" />
      <rect x="12" y="4" width="4" height="4" />
      <rect x="8" y="8" width="4" height="4" />
      <rect x="16" y="8" width="4" height="4" />
      <rect x="4" y="12" width="4" height="4" />
      <rect x="12" y="12" width="4" height="4" />
      <rect x="8" y="16" width="4" height="4" />
      <rect x="16" y="16" width="4" height="4" />
    </g>
  {:else if kind === "table"}
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <path d="M3 9h18M3 14h18M9 4v16M15 4v16" />
  {:else if kind === "switch"}
    <rect x="3" y="7" width="18" height="10" rx="5" />
    <circle cx="16" cy="12" r="2.8" fill="currentColor" stroke="none" />
  {:else if kind === "tooltip"}
    <path d="M4 6h16v10h-9l-3 3v-3H4z" />
  {:else if kind === "stars"}
    <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  {:else if kind === "video"}
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M10 9l5 3-5 3z" fill="currentColor" stroke="none" />
  {:else if kind === "map"}
    <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
    <path d="M9 4v14M15 6v14" />
  {:else if kind === "tag"}
    <rect x="3" y="7" width="18" height="10" rx="5" />
    <path d="M8 12h8" stroke-width="1.6" />
  {/if}
</svg>

<style>
  .comp-icon {
    display: block;
    flex: 0 0 18px;
    color: inherit;
    opacity: 0.85;
  }
  :global(button:hover) > .comp-icon,
  :global(button.hi) > .comp-icon,
  :global(button.armed) > .comp-icon,
  :global(button:focus-visible) > .comp-icon {
    opacity: 1;
  }
</style>
