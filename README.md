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
