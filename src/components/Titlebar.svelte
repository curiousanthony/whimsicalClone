<script lang="ts">
  import {
    ChevronLeft,
    ChevronDown,
    CloudOff,
    Pencil,
    Info,
    FolderSearch,
    Save,
    Download,
    House,
  } from "@lucide/svelte";
  import whimsyIcon from "../assets/whimsy-icon.png";
  import { onMount } from "svelte";

  let {
    title,
    status = "",
    offline = false,
    onHome,
    onRename,
    onInfo,
    onSaveAs,
    onExport,
    onShowInFinder,
  }: {
    title: string;
    status?: string;
    offline?: boolean;
    onHome: () => void;
    onRename?: (name: string) => void;
    onInfo?: () => void;
    onSaveAs?: () => void;
    onExport?: () => void;
    /** Show in Finder; not provided in the browser build, where the option is hidden. */
    onShowInFinder?: () => void;
  } = $props();

  let menu = $state(false);
  let editing = $state(false);
  let value = $state("");

  /** Escape was pressed: the blur that follows must not save. */
  let cancelled = false;

  function startRename() {
    menu = false;
    value = title;
    cancelled = false;
    editing = true;
  }
  function commit() {
    if (!editing) return;
    editing = false;
    if (cancelled) return;
    const n = value.trim();
    if (n && n !== title) onRename?.(n);
  }
  /** Focus the field and select the current name, so typing replaces it. */
  function focusSelect(node: HTMLInputElement) {
    // after the click that opened the field has finished, otherwise it can steal focus back
    // focus synchronously, so the very next keystroke already goes into the field
    node.focus();
    node.select();
    // the click that opened the field may still move the caret to its end: select again after it
    queueMicrotask(() => {
      if (document.activeElement === node) node.select();
    });
  }
  onMount(() => {
    const close = () => (menu = false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  });
</script>

<!-- The whole bar is a native drag region; buttons inside stay clickable. -->
<header class="titlebar" data-tauri-drag-region>
  <button class="tb-btn" onclick={onHome} aria-label="Back to home"><ChevronLeft size={16} /> Home</button>
  <img class="file-icon" src={whimsyIcon} alt="" draggable="false" data-tauri-drag-region />
  {#if editing}
    <input
      class="title-input"
      aria-label="Board name"
      use:focusSelect
      bind:value
      onkeydown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
        if (e.key === "Escape") {
          cancelled = true;
          editing = false;
        }
        e.stopPropagation();
      }}
      onblur={commit}
    />
  {:else}
    <div class="title-wrap">
      <button class="title" aria-label="Rename board" title="Rename" onclick={startRename}>
        {title}
      </button>
      <button
        class="title-menu"
        aria-label="Board menu"
        aria-haspopup="menu"
        aria-expanded={menu}
        onclick={(e) => {
          e.stopPropagation();
          menu = !menu;
        }}
      >
        <ChevronDown size={13} />
      </button>
      {#if menu}
        <div
          class="menu glass"
          role="menu"
          tabindex="-1"
          onclick={(e) => e.stopPropagation()}
          onkeydown={() => {}}
        >
          <button role="menuitem" onclick={startRename}><Pencil size={15} />Rename</button>
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onInfo?.();
            }}
          >
            <Info size={15} />Board info
          </button>
          {#if onShowInFinder}
            <button
              role="menuitem"
              onclick={() => {
                menu = false;
                onShowInFinder?.();
              }}
            >
              <FolderSearch size={15} />Show in Finder
            </button>
          {/if}
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onSaveAs?.();
            }}
          >
            <Save size={15} />Save as…
          </button>
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onExport?.();
            }}
          >
            <Download size={15} />Export…
          </button>
          <div class="sep"></div>
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onHome();
            }}
          >
            <House size={15} />Back to home
          </button>
        </div>
      {/if}
    </div>
  {/if}
  <span class="spacer" data-tauri-drag-region></span>
  {#if status}<span class="status" class:offline role="status" data-tauri-drag-region>
      {#if offline}<CloudOff size={13} />{/if}{status}
    </span>{/if}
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
  /* Whimsy Liquid Glass app icon (includes its own transparent margin). */
  .file-icon {
    width: 28px;
    height: 28px;
    margin: -3px;
    display: block;
    user-select: none;
  }
  .title-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
  .title-menu {
    display: inline-flex;
    align-items: center;
    border: 0;
    background: transparent;
    padding: 4px 4px;
    border-radius: 6px;
    color: var(--muted, #5f6f7e);
  }
  .title-menu:hover {
    background: rgba(41, 56, 69, 0.07);
  }
  .title {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    background: transparent;
    font-weight: 600;
    padding: 4px 6px;
    border-radius: 8px;
  }
  .title:hover {
    background: rgba(41, 56, 69, 0.07);
  }
  .title-input {
    font-weight: 600;
    border: 1px solid #2484d4;
    border-radius: 7px;
    padding: 3px 6px;
    outline: none;
    box-shadow: 0 0 0 2px rgba(36, 132, 212, 0.25);
    user-select: text;
  }
  .menu {
    position: absolute;
    top: 34px;
    left: 0;
    width: 190px;
    padding: 6px;
    border-radius: 12px;
    background: var(--glass-strong);
    display: flex;
    flex-direction: column;
    z-index: 40;
  }
  .menu button {
    display: flex;
    align-items: center;
    gap: 9px;
    border: 0;
    background: transparent;
    text-align: left;
    padding: 6px 9px;
    border-radius: 7px;
    font-size: 13px;
    white-space: nowrap;
  }
  .menu button :global(svg) {
    flex: none;
    color: var(--muted, #5f6f7e);
  }
  .menu button:hover {
    background: var(--glass-hover);
  }
  .sep {
    height: 1px;
    background: rgba(41, 56, 69, 0.1);
    margin: 4px 0;
  }
  .spacer {
    flex: 1;
    align-self: stretch;
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--muted);
    font-size: 12.5px;
  }
  .status.offline {
    color: var(--danger);
    font-weight: 600;
  }
</style>
