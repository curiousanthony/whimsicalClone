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
    <path d="M20 13V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7" />
    <path d="M21.4 15.6a1.6 1.6 0 0 0-2.3 2.3L14 23l-1 .2.2-1z" stroke-width="1.5" />
  {:else if kind === "lorem"}
    <path
      d="M15.8 8.2c.6-2.4-1.4-4-3.2-3.1-1.6.8-1.4 2.8.4 3.3 1.6.4 3.4-.2 3.2-1.8M13.2 8.6c-.6 3.4-1.2 6.6-2.4 8.8-1 1.8-3.2 2.2-3.6.6-.3-1.2 1-1.8 2-1.2M10.8 17.4c1 1.6 3.6 1.8 5.4.2M9.6 15.2c-1.8.2-3.6 1-4.4 2.6"
      stroke-width="2.3"
    />
  {:else if kind === "block"}
    <path
      d="M3 7h5M10.5 7h4M17 7h4M3 12h3M8.5 12h7M18 12h3M3 17h6M11.5 17h5.5M19.5 17H21"
      stroke-width="2.4"
    />
  {:else if kind === "slider"}
    <path d="M3 12h6M15 12h6" />
    <circle cx="12" cy="12" r="3" />
  {:else if kind === "progress"}
    <path d="M3 12h10" stroke-width="3" />
    <path d="M14 12h7" stroke-opacity="0.45" stroke-width="2" />
  {:else if kind === "overlay"}
    <g fill="currentColor" stroke="none">
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.6" />
      <rect x="13" y="3.5" width="7.5" height="7.5" rx="1.6" />
      <rect x="3.5" y="13" width="7.5" height="7.5" rx="1.6" />
      <rect x="13" y="13" width="7.5" height="7.5" rx="1.6" />
    </g>
  {:else if kind === "table"}
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <path d="M3 9h18M3 14h18M9 4v16M15 4v16" />
  {:else if kind === "switch"}
    <rect x="3" y="7" width="18" height="10" rx="5" />
    <circle cx="16" cy="12" r="2.8" fill="currentColor" stroke="none" />
  {:else if kind === "tooltip"}
    <path
      d="M6 5h12a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 18 16h-7l-4 3.5V16H6a2.5 2.5 0 0 1-2.5-2.5v-6A2.5 2.5 0 0 1 6 5z"
    />
  {:else if kind === "stars"}
    <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  {:else if kind === "video"}
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M10 9l5 3-5 3z" fill="currentColor" stroke="none" />
  {:else if kind === "map"}
    <path d="M3 6.5 8.5 4l7 2.5L21 4v13.5L15.5 20l-7-2.5L3 20z" fill="currentColor" fill-opacity="0.25" />
    <path d="M8.5 4v13.5M15.5 6.5V20" />
    <path
      d="M12 7.2c-1.5 0-2.6 1.1-2.6 2.5 0 1.9 2.6 4.3 2.6 4.3s2.6-2.4 2.6-4.3c0-1.4-1.1-2.5-2.6-2.5z"
      fill="#2b3440"
      stroke-width="1.4"
    />
  {:else if kind === "tag"}
    <path d="M8.5 5.5h10A2.5 2.5 0 0 1 21 8v8a2.5 2.5 0 0 1-2.5 2.5h-10L3 12z" />
    <circle cx="8.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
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
