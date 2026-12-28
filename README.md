# Whimsy

**Whimsy** (formerly “Whimsical Clone”) is a personal, **fully offline** Mac app for wireframes, mind maps, diagrams and drawing, with Whimsical's look and keyboard shortcuts. No account, no collaboration, no templates, no network at runtime.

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
open "src-tauri/target/release/bundle/macos/Whimsy.app"
```

CI also builds the `.app` on `macos-latest` for every pull request and uploads it as the **Whimsy-macOS** artifact. The app is not signed or notarised, so the first time you open a downloaded copy, right-click it and choose **Open**.

## In-app updates

Every push to `main` runs the **Release** workflow (`.github/workflows/release.yml`). It builds the universal Mac app with version `0.1.<run number>`, signs the updater bundle, and publishes it as the latest GitHub Release together with `latest.json`.

The app checks `releases/latest/download/latest.json` a few seconds after launch. When the release is newer, a small banner offers **Update & restart**: it downloads the signed bundle (progress shown), installs it and relaunches. The Home sidebar footer shows the current version and **Check for updates**; on a board, the same action is in the ⌘K command menu. A failed background check (for example offline) is silent, so offline work is never interrupted.

Updates are verified with a minisign key. The public key is in `src-tauri/tauri.conf.json`; the private key lives only in the `TAURI_SIGNING_PRIVATE_KEY` Actions secret. If that key is lost, installed copies can no longer be updated in place.

The first copy that contains the updater still has to be installed once by hand (download the `.dmg` from the latest release). After that, updates happen from inside the app.

To preview the update UI in the browser build, add `?updaterMock=available` (or `uptodate`, `offline`, `download-error`) to the URL.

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

## Files, library and Home screen (Phase 3)

**Where boards live (macOS):** `~/Library/Application Support/com.curiousanthony.whimsicalclone/`

The app was renamed from “Whimsical Clone” to **Whimsy**. The bundle identifier `com.curiousanthony.whimsicalclone` is intentionally unchanged, so the renamed app keeps reading the same Application Support folder and existing boards stay where they are. The on-disk board format id (`whimsical-clone/board`) and the `.wcboard` extension are unchanged for the same reason.

| Path | What |
|---|---|
| `library/<id>.wcboard` | New boards (the default location). |
| `index.json` (+ `index.json.bak`) | The app index: one entry per board (id, name, in-app folder, file path, thumbnail, content hash, created / modified / opened dates, trash state) plus the in-app folders. |
| `backups/<id>.wcboard` | Local backup of the last saved version of **every** board, including boards saved on a NAS. |
| `thumbnails/<id>.png` | Cached home-screen thumbnails. |

**Save as…** writes the board to any folder (for example a NAS share), then points the index at the new file. Id, name, in-app folder, thumbnail and dates are kept, and the old file is removed. **Export…** writes a copy and leaves the board where it is. **Import…** adds a copy of a `.wcboard` file to the library.

**Safe saves.** Every save is atomic, done in Rust in `src-tauri/src/fsops.rs`:
1. Write to a temporary file in the same folder.
2. `fsync` the temporary file.
3. Rename it over the board, then `fsync` the folder.

The local backup is written first, then the real file. A crash, a kill or a NAS disconnect in the middle of a save therefore leaves the previous valid file, and leftover temp files are cleaned up at the next launch. This is tested in both Rust (`cargo test`) and TypeScript (`tests/library.test.ts`).

**Offline or missing files.** A board whose location can't be reached keeps its card, dimmed, with **Unavailable: NAS offline** or **File not found**, plus **Retry** and **Relink…** buttons. Reachability checks run on a helper thread with a 3-second timeout, so a hung NAS never freezes the app. Opening such a board uses the local backup. Autosave then shows **Not saved: location unavailable** and retries every 5 seconds until the NAS is back.

**Autosave and thumbnails.** Changes autosave 0.5 seconds after the last edit, and again when you leave the board or close the window. Thumbnails are rendered in the background, 2.5 seconds after a save and when you leave the board, **only when the content hash changed**.

**Home screen** (opens on launch):
- **Navigation:** Recent, All boards, in-app folders (create, double-click to rename, delete), No folder, Trash.
- **Search:** global search on names and on the text inside boards (⌘J, ⌘⇧F or ⌘F). It stays well under 100 ms for 500 boards (checked in `tests/library.test.ts`).
- **Board cards:** each card has a menu with Open, Rename, Move to folder, Board info (shows the path), Save as…, Export…, Duplicate and Move to Trash. You can also drag a card onto a folder.
- **Shortcut:** ⌘N creates a new board.

### Board file format (`.wcboard`, version 1)

The file is pretty-printed UTF-8 JSON, documented in `src/lib/storage/format.ts`:

```json
{
 "format": "whimsical-clone/board",
 "version": 1,
 "id": "b3r3xmngiptn3",
 "name": "Product ideas",
 "createdAt": "2026-12-15T14:00:00.000Z",
 "modifiedAt": "2026-12-15T14:05:00.000Z",
 "elements": [
  { "id": "e…", "type": "rect", "x": 0, "y": 0, "w": 160, "h": 96, "rotation": 0, "groupIds": [], "locked": false,
    "radius": 4, "text": "", "style": { "fill": "#ffffff", "stroke": "#293845", "strokeStyle": "solid", "strokeWidth": 1.5, "opacity": 1 } }
 ]
}
```

`elements` are listed back to front. Coordinates are canvas units (1 unit = 1 px at 100 % zoom). A future format bumps `version` and adds a migration in `parseBoard`.

The browser build (`pnpm dev`, Playwright) uses the same code with an in-browser file store (IndexedDB), and it asks for file paths with a prompt instead of the native save panel.

## Diagramming (Phase 4)

- **Shapes** follow the documented letter keys in diagram mode: R rectangle, U pill, O oval, D diamond, A trapezoid, G triangle, Y cylinder, B bracket, V star, J cloud. H enters drawing mode, so the hexagon is **S then H** (or All tools, `/`). A click places a default-size shape that lines up with its neighbours; a drag draws it at any size. The tool goes back to Select after one use.
- **Text** (T), **sticky notes** (N), **sections** (`.`). ↩ or a double-click edits text; Esc or a click outside finishes; the whole edit is one undo step. Shapes grow to fit their text. A double-click on empty canvas starts a text block.
- **Connectors** (C or L, or drag a connection dot on a hovered shape). Ends attach to shapes and follow them when they move, are saved with the board, and can be dragged to another shape. Elbow (default), straight or curved; arrowheads at either end; dashed; a label (↩ on a selected connector). Deleting a shape deletes its connectors.
- **Quick add**: ⌥ + arrow, or a click on a connection dot, adds a connected copy on that side, stepping aside if the spot is taken.
- **Snapping**: grid (12 px) plus object snapping to edges and centres, with red guides. Hold ⌘ for grid only, backtick for no snapping.
- The look of shapes, connectors, colours and panels is this app's own design. The shortcuts and behaviour follow Whimsical's documentation.

## Mind maps (Phase 5)

- **M** then a click starts a map: type the central topic, then:
  - **Tab** adds a child.
  - **↩** adds a sibling.
  - **⌘↩** adds a sibling above.
  - **⌥↩** inserts a parent.
  - **⇧↩** adds a line break.
- With a node selected:
  - Arrow keys move between nodes.
  - Typing replaces the node's text, and ↩ / Tab work without editing first.
  - **⌘/** collapses or expands the node.
  - **⌃⌘]** / **⌃⌘[** indent and outdent it.
  - Deleting the node deletes its branch.
- **Layout and moving:** the map lays itself out to the right of the root. Siblings never overlap, and each main branch gets its own colour. Dragging the root moves the whole map; dragging a node onto another node moves the branch there.
- **⇧X** (icon on a node) is a stub until the icon picker lands in Phase 8.
- Nodes, collapse state and layout are saved in the board file.

## Wireframing (Phase 6)

- **Enter and leave:** **W** (or the wireframe button) enters wireframe mode; **Q**, Esc or the diagram button leaves it. The toolbar swaps to frames and components, the dot grid hides, and positions snap to whole pixels instead of the 12 px grid.
- **Frames:**
  - **F** places a phone frame. The Frame button lists phone, tablet and desktop.
  - A frame's title sits above it: drag the title to move the frame and everything inside it, and press ↩ (or double-click the title) to rename it.
  - The context bar switches a frame between Phone, Tablet and Desktop.
- **Components (letters work in wireframe mode):**
  - **B** button, **P** text input, **L** or **D** line, **G** image, **V** avatar, **A** annotation (numbered automatically), **R** rectangle, **O** circle, **T** text, **C** connector.
  - **E** opens the components panel, which also has link, checkbox, radio button, switch, dropdown, textarea, tabs, table, slider, progress bar and placeholder cross.
  - All of them are also in All tools (**/**), so they can be used on any board.
- **Labels and states:**
  - ↩ edits a component's label. Links, checkboxes, radios and switches size themselves to their label.
  - Tabs and table headers take comma-separated names ("Home, Search, Profile").
  - The context bar toggles Filled (button), Checked, Selected and On.
- **Lines:** a line follows your drag direction. **⇧**-click places a vertical line. **⌘**-click spans the frame you clicked in.
- **Connecting frames:** connectors join frames to sketch a user flow.
- **Not in v1:** components (reusable symbols) are out for v1, per spec decision 8.
