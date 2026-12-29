# Architecture

Whimsy is built to stay small, fast, and 100% offline.

---

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| **Native shell** | **Tauri 2** | Uses system WebKit so the universal `.app` stays compact and launches instantly. Provides real macOS window chrome: transparent window, overlay title bar with inset traffic lights, and native vibrancy (`macOSPrivateApi`) for the Liquid Glass look, plus a small Rust core for atomic file operations. |
| **UI** | **Svelte 5 (runes) + TypeScript (strict)** | Minimal runtime overhead and fine-grained reactivity so chrome stays light while the canvas redraws smoothly. |
| **Canvas** | **Custom Canvas 2D engine** | Plain TypeScript modules with zero Tauri dependency — fast to render and directly unit-tested with Vitest. |
| **Build / dev** | **Vite** | Instant hot reload in both native (`bun run tauri dev`) and browser (`bun run dev`) modes. |
| **Tests** | **Vitest + Playwright + Cargo test** | Pure TS unit tests, full end-to-end UI tests in Chromium, and Rust filesystem safety tests. |
| **Icons & font** | **Lucide** + **Dinsical** (OFL, bundled in `src/assets/fonts`) | Bundled at build time; nothing is fetched over the network at runtime. |

---

## Canvas Modules (`src/lib/canvas/`)

| Module | Role |
| --- | --- |
| `types.ts` | Serializable scene model (`SceneData`: elements by id, paint order, and nested `groupIds`). |
| `scene.ts` | `Scene`: transactions, diff-based undo/redo history (one step per gesture), selection, and a `revision` counter for autosave and thumbnails. |
| `camera.ts` | Pan and zoom transforms (`screen = world × zoom + offset`), zoom steps, and fit-to-content / fit-to-selection. |
| `keyboard.ts` | Mode-aware keymap that binds to the **character typed** (AZERTY-friendly). |
| `editor.ts` | Pointer gestures (select, marquee, move, resize, `⌥`-drag duplicate, create, pan), smart guides, Esc-to-cancel, and editing commands. |
| `mindmap.ts` | Automatic mind map tree layout, branch colors, icons, and collapse/expand folding. |
| `connectors.ts` | Smart anchor selection and elbow/straight/curved connector routing with inline labels. |
| `wireframe.ts` | Device frames (iPhone, Window, Tablet, Watch, Android, iPhone Duo) and low-fidelity UI components. |
| `toolbar.ts` | Data-driven floating toolbars and panels for Diagram, Wireframe, and Drawing modes. |
| `renderer.ts` | High-DPI Canvas 2D renderer. |

---

## Native Window & Liquid Glass

On macOS, Tauri applies native window vibrancy and an overlay title bar with inset traffic lights. In the browser dev build (`bun run dev`), an in-browser file store (`WebFs`) mirrors the Rust filesystem API so every UI flow can be developed and tested without a Mac.
