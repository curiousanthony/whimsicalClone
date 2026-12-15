<script lang="ts">
  import Keys from "./Keys.svelte";
  let { label, keys, note }: { label: string; keys?: string[]; note?: string } = $props();
</script>

<span class="tip" role="tooltip">
  {label}{#if note}<em>{note}</em>{/if}<Keys {keys} />
</span>

<style>
  .tip {
    display: none;
    position: absolute;
    left: calc(100% + 10px);
    top: 50%;
    transform: translateY(-50%);
    align-items: center;
    gap: 8px;
    white-space: nowrap;
    background: #1f2730;
    color: #fff;
    font-size: 13px;
    font-weight: 500;
    padding: 5px 6px 5px 9px;
    border-radius: 6px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    pointer-events: none;
    z-index: 40;
  }
  em {
    font-style: normal;
    font-size: 11.5px;
    opacity: 0.5;
  }
  :global(:hover) > .tip {
    display: inline-flex;
  }
</style>
