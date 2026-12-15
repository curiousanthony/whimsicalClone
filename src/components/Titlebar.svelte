<script lang="ts">
  import { ChevronLeft, Workflow } from "@lucide/svelte";

  let { title, status = "", onHome }: { title: string; status?: string; onHome: () => void } = $props();
</script>

<!-- The whole bar is a native drag region; buttons inside stay clickable. -->
<header class="titlebar" data-tauri-drag-region>
  <button class="tb-btn" onclick={onHome} aria-label="Back to home"><ChevronLeft size={16} /> Home</button>
  <span class="file-icon" data-tauri-drag-region><Workflow size={14} /></span>
  <span class="title" data-tauri-drag-region>{title}</span>
  <span class="spacer" data-tauri-drag-region></span>
  {#if status}<span class="status" data-tauri-drag-region>{status}</span>{/if}
</header>

<style>
  .titlebar {
    position: absolute;
    inset: 0 0 auto 0;
    height: var(--titlebar-h);
    display: flex;
    align-items: center;
    gap: 10px;
    /* leave room for the macOS traffic lights */
    padding: 0 14px 0 84px;
    background: rgba(240, 244, 247, 0.55);
    -webkit-backdrop-filter: blur(18px) saturate(1.5);
    backdrop-filter: blur(18px) saturate(1.5);
    border-bottom: 1px solid rgba(41, 56, 69, 0.08);
    z-index: 20;
  }
  .tb-btn {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    border: 0;
    background: rgba(41, 56, 69, 0.06);
    border-radius: 9px;
    padding: 4px 10px 4px 6px;
    font-size: 13px;
  }
  .tb-btn:hover {
    background: rgba(41, 56, 69, 0.12);
  }
  .file-icon {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: var(--purple);
    color: #fff;
    display: grid;
    place-items: center;
  }
  .title {
    font-weight: 600;
  }
  .spacer {
    flex: 1;
    align-self: stretch;
  }
  .status {
    color: var(--muted);
    font-size: 12.5px;
  }
</style>
