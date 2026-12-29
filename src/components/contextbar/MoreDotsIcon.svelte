<script lang="ts">
  let { size = 18 }: { size?: number } = $props();
</script>

<svg class="cb-more-dots" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
  <circle cx="5" cy="10" r="1.45" />
  <circle cx="10" cy="10" r="1.45" />
  <circle cx="15" cy="10" r="1.45" />
</svg>

<style>
  .cb-more-dots {
    display: block;
    fill: currentColor !important;
    stroke: none !important;
  }
</style>
