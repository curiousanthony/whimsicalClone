<script lang="ts">
  let { keys }: { keys?: string[] } = $props();
</script>

{#if keys && keys.length}
  <span class="keys">
    {#each keys as k, i (i)}
      {#if i > 0}<span class="then">then</span>{/if}<kbd>{k}</kbd>
    {/each}
  </span>
{/if}

<style>
  .keys {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  kbd {
    font-family: inherit;
    font-size: 11.5px;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    display: inline-grid;
    place-items: center;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.14);
    color: rgba(255, 255, 255, 0.85);
  }
  .then {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.45);
  }
</style>
