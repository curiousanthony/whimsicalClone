<script lang="ts">
  import { X, HardDrive, FolderOpen, Copy } from "@lucide/svelte";
  import type { BoardEntry, Library } from "../lib/storage/library";
  import { describeProblem } from "../lib/storage/library";

  let {
    lib,
    entry,
    version,
    onClose,
    onSaveAs,
    onExport,
    onRelink,
  }: {
    lib: Library;
    entry: BoardEntry;
    version: number;
    onClose: () => void;
    onSaveAs: () => void;
    onExport: () => void;
    onRelink: () => void;
  } = $props();

  const info = $derived.by(() => {
    void version;
    const loc = lib.locationOf(entry);
    const status = lib.status.get(entry.id) ?? "ok";
    const folder = lib.folders.find((f) => f.id === entry.folderId)?.name ?? "No folder";
    return { loc, status, folder };
  });
  const fmt = (t: number) =>
    new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
</script>

<div class="scrim" role="presentation" onclick={onClose}></div>
<div class="sheet glass" role="dialog" aria-label="Board info">
  <header>
    <h2>Board info</h2>
    <button class="x" aria-label="Close" onclick={onClose}><X size={16} /></button>
  </header>
  <dl>
    <dt>Name</dt>
    <dd>{entry.name}</dd>
    <dt>Folder</dt>
    <dd>{info.folder}</dd>
    <dt>Location</dt>
    <dd class="loc">
      {#if info.loc === "library"}<HardDrive size={14} /> App library{:else}<FolderOpen size={14} /> Saved elsewhere{/if}
      {#if info.status !== "ok"}<span class="bad">· {describeProblem(info.status)}</span>{/if}
    </dd>
    <dt>Path</dt>
    <dd class="path" data-testid="board-path">
      <code>{entry.path}</code>
      <button
        class="copy"
        aria-label="Copy path"
        title="Copy path"
        onclick={() => navigator.clipboard?.writeText(entry.path)}
      >
        <Copy size={13} />
      </button>
    </dd>
    <dt>Created</dt>
    <dd>{fmt(entry.createdAt)}</dd>
    <dt>Last edited</dt>
    <dd>{fmt(entry.modifiedAt)}</dd>
  </dl>
  <footer>
    {#if info.status !== "ok"}<button onclick={onRelink}>Relink…</button>{/if}
    <button onclick={onExport}>Export…</button>
    <button class="primary" onclick={onSaveAs}>Save as…</button>
  </footer>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: rgba(41, 56, 69, 0.12);
    z-index: 50;
  }
  .sheet {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 460px;
    padding: 18px 20px;
    background: var(--glass-strong);
    border-radius: 18px;
    z-index: 51;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  .x {
    border: 0;
    background: transparent;
    border-radius: 8px;
    width: 28px;
    height: 28px;
    display: grid;
    place-items: center;
  }
  .x:hover {
    background: var(--glass-hover);
  }
  dl {
    display: grid;
    grid-template-columns: 96px 1fr;
    gap: 8px 12px;
    margin: 16px 0;
    font-size: 13px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .path code {
    font-size: 12px;
    background: rgba(41, 56, 69, 0.06);
    padding: 3px 6px;
    border-radius: 6px;
    overflow-wrap: anywhere;
    user-select: text;
  }
  .copy {
    border: 0;
    background: transparent;
    padding: 4px;
    border-radius: 6px;
  }
  .bad {
    color: var(--danger);
  }
  footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  footer button {
    border: 0;
    border-radius: 10px;
    padding: 7px 14px;
    background: rgba(41, 56, 69, 0.07);
    font-weight: 600;
  }
  footer button:hover {
    background: rgba(41, 56, 69, 0.12);
  }
  footer .primary {
    background: var(--accent);
    color: #fff;
  }
</style>
