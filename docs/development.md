# Development & Installation

## Installing on macOS

### Direct Download (Recommended)

Download the latest Apple Silicon `.dmg` from [**GitHub Releases**](https://github.com/curiousanthony/whimsy/releases/latest) and drag **Whimsy.app** into **Applications**.

Because the app is not Apple-notarized yet, right-click **Whimsy.app** → **Open** on first launch.

### Homebrew Cask

A ready-to-use Homebrew Cask definition lives in [`Casks/whimsy.rb`](../Casks/whimsy.rb). You can install from a local checkout or publish it to a Homebrew tap:

```sh
brew install --cask ./Casks/whimsy.rb
```

*(Once published to a tap such as `curiousanthony/homebrew-tap`, users will be able to run `brew install --cask curiousanthony/tap/whimsy`.)*

---

## Building From Source

### Requirements

- macOS 13+ (for native Tauri builds; Linux/macOS work for the web build and tests)
- Node 22
- Bun 1.4+
- Rust stable (`rustup`) + Xcode Command Line Tools (for `bun run tauri`)

### Dev Loop

```sh
bun install
bun run tauri dev      # opens the native macOS window with hot reload
bun run dev            # runs the UI in a browser at http://localhost:1420 (in-browser file store)
```

### Checks & Tests

These same checks run in CI on every pull request:

```sh
bun run check          # svelte-check + TypeScript (strict)
bun run lint           # ESLint + bun fmt --check
bun run test           # Vitest unit tests
bun run test:e2e       # Playwright end-to-end tests (builds and serves the web build)
cargo test --manifest-path src-tauri/Cargo.toml
```

### Build a `.app` Locally

```sh
bun run tauri build --bundles app
open "src-tauri/target/release/bundle/macos/Whimsy.app"
```

---

## In-App Updates & Release Pipeline

Start the **Release** workflow (`.github/workflows/release.yml`) by hand from the Actions tab on `main`. It builds a native Apple Silicon macOS binary with version `0.1.<run number>`, signs the updater archive with a minisign key, and publishes `.dmg`, `.app.tar.gz`, `.sig`, and `latest.json` to GitHub Releases. To test a build without publishing a release, uncheck **publish** (or pass `-f publish=false` to `gh workflow run`); the signed bundles are then uploaded only as a workflow artifact.

- Installed copies check `releases/latest/download/latest.json` shortly after launch.
- When a newer version is available, a subtle banner offers **Update & restart**.
- Manual checks live in the Home sidebar footer (**Check for updates**) and the `⌘K` command menu.
- Offline checks fail silently so offline work is never interrupted.
- The signing public key is stored in `src-tauri/tauri.conf.json`; the private key lives only in the `TAURI_SIGNING_PRIVATE_KEY` GitHub Actions secret.

To preview the updater states in the browser build, append `?updaterMock=available` (or `uptodate`, `offline`, `download-error`) to the URL.
