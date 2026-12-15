# Whimsical Clone

A personal, **fully offline** Mac app for wireframes, mind maps, diagrams and drawing, with Whimsical's look and keyboard shortcuts. No account, no collaboration, no templates, no network at runtime.

- Approved spec: [issue #2](https://github.com/curiousanthony/whimsicalClone/issues/2) · Roadmap: [issue #1](https://github.com/curiousanthony/whimsicalClone/issues/1)
- Reference screens: [`prototypes/`](prototypes/) (open `prototypes/index.html` in a browser)
- The previous AI-generated attempt is preserved on branch `archive/whimsical-ai-attempt`.

## Stack and why

| Piece | Choice | Why |
|---|---|---|
| Native shell | **Tauri 2** | Uses the system WebKit, so the `.app` is a few MB and starts instantly. Gives real macOS window chrome: transparent window, overlay title bar with inset traffic lights, and native vibrancy (`macOSPrivateApi`) for the Liquid Glass look. Small Rust core for the file work that must be safe (atomic saves). |
| UI | **Svelte 5 (runes) + TypeScript (strict)** | Very little runtime and very little code per component; fine-grained reactivity keeps the chrome cheap while the canvas redraws. |
| Build / dev | **Vite** | Instant hot reload in `pnpm tauri dev`. |
| Tests | **Vitest** (pure TS logic) + **Playwright** (UI, against the Vite web build in Chromium) | The canvas engine and file logic are plain TypeScript modules with no Tauri dependency, so they are unit-tested directly. |
| Icons / fonts | **Lucide** (bundled at build time), **Dinsical** (Whimsical's own OFL font, bundled in `src/assets/fonts`) | Nothing is fetched at runtime. |

## Dev loop

Requirements: macOS 13+, Node 22, pnpm 10, Rust stable (`rustup`), Xcode command line tools.

```sh
pnpm install
pnpm tauri dev      # opens the native window; edits to .svelte/.ts files hot-reload without restarting
pnpm dev            # same UI in a browser at http://localhost:1420 (uses an in-browser file store)
```

Checks (also run in CI):

```sh
pnpm check          # svelte-check + TypeScript (strict)
pnpm lint           # ESLint + Prettier
pnpm test           # Vitest unit tests
pnpm test:e2e       # Playwright UI tests (builds and serves the web build)
cargo test --manifest-path src-tauri/Cargo.toml
```

## Build a `.app`

```sh
pnpm tauri build --bundles app
open "src-tauri/target/release/bundle/macos/Whimsical Clone.app"
```

CI also builds the `.app` on `macos-latest` for every pull request and uploads it as the **Whimsical-Clone-macOS** artifact. The app is not signed or notarised, so the first time you open a downloaded copy, right-click it and choose **Open**.

## Window and Liquid Glass

`src-tauri/tauri.conf.json`: transparent window, `macOSPrivateApi`, `titleBarStyle: Overlay`, `hiddenTitle`, traffic lights inset at (18, 22), native `sidebar` vibrancy behind the page, light theme forced. The page background is transparent; glass panels use CSS `backdrop-filter` with a translucent white fill and a bright edge (`.glass` in `src/app.css`). With *Reduce transparency* on, panels fall back to solid white. The top bar is a `data-tauri-drag-region`, so the window drags from it.

## Canvas engine (Phase 2)

**Rendering: one Canvas2D `<canvas>`, redrawn on demand.** The board is drawn by `src/lib/canvas/renderer.ts`. It draws the dot grid, then the elements (culled to the viewport, and simplified when they are tiny on screen), then the selection overlay in screen space. It redraws only when something changes, at most once per animation frame. With 2,000 elements, a full redraw while panning and zooming takes about **2.4 ms median and 3.8 ms p95** in headless Chromium on the build box. That's well inside the 16.7 ms budget for 60 fps (checked by `e2e/canvas.spec.ts`).

Why not the alternatives:
- **DOM or SVG nodes per element**: thousands of nodes make layout and style recalculation the bottleneck when panning or zooming at 2,000+ elements.
- **WebGL libraries** (PixiJS and similar): faster in theory, but they bring a large dependency, worse text rendering, and complex hit-testing. Canvas2D already fits the budget with room to spare, and WebKit's Canvas2D is GPU-accelerated on macOS.
- **Konva or Fabric**: they keep a retained scene graph of objects that would duplicate our own scene model.

Text editing and other rich inputs (later phases) will be HTML overlays placed over the canvas.

**Pure TypeScript core** (`src/lib/canvas/`), with no Svelte and no Tauri, unit-tested with Vitest:

| Module | Role |
|---|---|
| `types.ts` | Serialisable scene model (`SceneData`: elements by id plus paint order; groups via `groupIds`). |
| `scene.ts` | `Scene`: transactions, a diff-based undo/redo history (one step per gesture), selection, and a `revision` counter (used by autosave and thumbnails). |
| `camera.ts` | Pan and zoom maths (`screen = world × zoom + offset`), zoom steps, fit. |
| `keyboard.ts` | A mode-aware keymap that fires on the **character typed** (AZERTY). Later phases only `register()` keys. |
| `editor.ts` | Tools, pointer gestures (select, marquee, move, resize, ⌥-drag duplicate, create, pan), Esc-to-cancel, and commands (duplicate, clipboard, z-order, group, lock, nudge, zoom). |
| `toolbar.ts` | Data-driven left toolbar, modelled on Whimsical's: mode block, Select/Hand, mode tools, shared tools, tool panels, and the drawing toolbar. |
| `renderer.ts` | Canvas2D renderer. |

Keyboard (Phase 2):
- **Zoom:** `=` / `-` zoom, `0` goes to 100 %, `1` fits the content, `2` fits the selection. Pinch or ⌘ + scroll also zooms, and Z + click zooms in.
- **Pan:** Space + drag, or scroll.
- **Edit:** ⌘Z / ⌘⇧Z, ⌘C / ⌘X / ⌘V, ⌘D, ⌘A, Delete, ⌘G / ⌘⇧G, `]` `[` ⌘] ⌘[, ⌘⇧L, arrow keys (⇧ = 12 px).
- **Tools:** R rectangle, S shapes panel, E components panel (wireframe).
- **Modes:** W wireframe, H drawing, Q / Esc leave the current mode.
- Hold `` ` `` (backtick) while dragging to move freely instead of snapping to the 12 px grid.
