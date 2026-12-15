<script lang="ts">
  import { Clock, LayoutGrid, Trash2, Search, Workflow, Plus, FolderPlus } from "@lucide/svelte";

  let { onNewBoard }: { onNewBoard: () => void } = $props();
</script>

<div class="home">
  <div class="drag" data-tauri-drag-region></div>
  <aside class="sidebar glass">
    <div class="brand"><span class="logo"><Workflow size={15} /></span>Whimsical clone</div>
    <nav>
      <button class="nav active"><Clock size={16} /> Recent</button>
      <button class="nav"><LayoutGrid size={16} /> All boards</button>
      <div class="section">Folders <FolderPlus size={14} /></div>
      <button class="nav"><Trash2 size={16} /> Trash</button>
    </nav>
  </aside>
  <section class="main">
    <header class="top" data-tauri-drag-region>
      <label class="search glass">
        <Search size={16} /><input placeholder="Search all boards and their content…" disabled /><kbd>⌘J</kbd>
      </label>
      <span class="spacer" data-tauri-drag-region></span>
      <button class="new" onclick={onNewBoard}><Plus size={16} /> New board</button>
    </header>
    <h1>Recent</h1>
    <div class="empty">Your boards will appear here.</div>
  </section>
</div>

<style>
  .home {
    position: absolute;
    inset: 0;
    display: flex;
    gap: 8px;
    padding: 8px;
    background:
      radial-gradient(1200px 600px at 90% 0%, rgba(123, 79, 224, 0.08), transparent 60%),
      radial-gradient(900px 500px at 60% 100%, rgba(45, 180, 160, 0.06), transparent 60%),
      rgba(236, 240, 246, 0.82);
  }
  .drag {
    position: absolute;
    inset: 0 0 auto 0;
    height: 40px;
  }
  .sidebar {
    position: relative;
    width: 228px;
    flex: none;
    padding: 44px 10px 12px;
    display: flex;
    flex-direction: column;
    background: rgba(255, 255, 255, 0.7);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    padding: 0 8px 14px;
  }
  .logo {
    width: 24px;
    height: 24px;
    border-radius: 7px;
    background: var(--purple);
    color: #fff;
    display: grid;
    place-items: center;
  }
  .nav {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    padding: 7px 8px;
    border-radius: 9px;
    text-align: left;
  }
  .nav:hover {
    background: var(--glass-hover);
  }
  .nav.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
  .section {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    padding: 16px 8px 6px;
  }
  .main {
    position: relative;
    flex: 1;
    padding: 4px 8px;
    min-width: 0;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 44px;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 8px;
    width: min(420px, 50%);
    padding: 7px 10px;
    border-radius: 12px;
    color: var(--muted);
  }
  .search input {
    flex: 1;
    border: 0;
    background: transparent;
    outline: none;
  }
  .search kbd {
    font-size: 11px;
    background: rgba(41, 56, 69, 0.07);
    padding: 1px 6px;
    border-radius: 6px;
  }
  .spacer {
    flex: 1;
    align-self: stretch;
  }
  .new {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    padding: 8px 14px;
    border-radius: 11px;
    box-shadow: 0 4px 14px rgba(123, 79, 224, 0.35);
  }
  h1 {
    font-size: 22px;
    margin: 18px 0 14px;
  }
  .empty {
    color: var(--muted);
  }
</style>
