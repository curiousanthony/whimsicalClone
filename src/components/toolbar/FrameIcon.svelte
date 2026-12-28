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
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
  {:else if kind === "window"}
    <rect x="2" y="4.5" width="20" height="15" rx="2" />
    <path d="M2 9h20" />
    <g fill="currentColor" stroke="none">
      <circle cx="5" cy="6.8" r="0.9" />
      <circle cx="7.8" cy="6.8" r="0.9" />
      <circle cx="10.6" cy="6.8" r="0.9" />
    </g>
  {:else if kind === "iphone"}
    <rect x="6.5" y="2" width="11" height="20" rx="2.6" />
    <path d="M10.4 4.6h3.2" stroke-width="1.6" />
  {:else if kind === "android"}
    <rect x="6.5" y="2" width="11" height="20" rx="1.6" />
  {:else if kind === "tablet"}
    <rect x="4.5" y="2.5" width="15" height="19" rx="2" />
  {:else if kind === "watch"}
    <rect x="6" y="6.5" width="11" height="11" rx="3" />
    <path d="M8.3 6.5 8.8 2.5h5.4l.5 4M8.3 17.5l.5 4h5.4l.5-4" />
  {:else if kind === "iphone-duo"}
    <rect x="6.5" y="2" width="11" height="20" rx="2.6" />
    <circle cx="14.6" cy="5" r="0.9" fill="currentColor" stroke="none" />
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
