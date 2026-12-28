<script lang="ts">
  let { kind }: { kind: string } = $props();
</script>

<svg
  class="frame-icon"
  data-frame-icon={kind}
  width="20"
  height="20"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if kind === "plain"}
    <rect x="2.5" y="4.5" width="19" height="15" rx="1.5" />
  {:else if kind === "window"}
    <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
    <path d="M2.5 10h19" />
    <g fill="currentColor" stroke="none">
      <circle cx="5.8" cy="7.25" r="1.05" />
      <circle cx="9.2" cy="7.25" r="1.05" />
      <circle cx="12.6" cy="7.25" r="1.05" />
    </g>
  {:else if kind === "iphone"}
    <rect x="6" y="2.5" width="12" height="19" rx="3" />
    <path d="M10.5 5.8h3M10.5 18.5h3" />
  {:else if kind === "android"}
    <rect x="6" y="2.5" width="12" height="19" rx="1.5" />
    <circle cx="12" cy="6" r="1.1" fill="currentColor" stroke="none" />
    <path d="M6 9.5h12" />
  {:else if kind === "tablet"}
    <rect x="4" y="2.5" width="16" height="19" rx="2.5" />
    <circle cx="12" cy="18.3" r="0.95" fill="currentColor" stroke="none" />
  {:else if kind === "watch"}
    <rect x="5.5" y="6" width="12" height="12" rx="3" />
    <path d="M8.5 6l.7-3.5h4.6l.7 3.5M8.5 18l.7 3.5h4.6l.7-3.5M20 10.5v3" />
    <path d="M11.5 9v3l2 1.2" />
  {:else if kind === "iphone-duo"}
    <rect x="2" y="4" width="8.5" height="16" rx="2" />
    <rect x="13.5" y="4" width="8.5" height="16" rx="2" />
    <path d="M5.8 7h2M16.3 7h2" />
  {/if}
</svg>

<style>
  .frame-icon {
    display: block;
    flex: 0 0 20px;
    color: inherit;
    opacity: 0.85;
  }
  :global(button:hover) > .frame-icon,
  :global(button.hi) > .frame-icon,
  :global(button.armed) > .frame-icon,
  :global(button:focus-visible) > .frame-icon {
    opacity: 1;
  }
</style>
