# Roadmap & Vision

**Ideating isn't dead.** Work got faster: designers, engineers, founders, and builders prompt and ship in hours. What still takes care is getting clear before anything gets built, and putting what's in your head onto a canvas is still the fastest way to do that.

That picture doesn't stay in a silo. A screenshot or an export of a board is clear visual context for an AI agent such as Cursor, Claude, or Codex, so it builds what you meant instead of guessing. Whimsy is where that thinking happens: a calm, keyboard-first canvas on native macOS, with local files you control and no browser tab, login screen, or subscription in the way.

Next, native local AI and MCP support will let agents read and co-edit your boards directly. It stays opt-in and local-first.

---

## Shipped Today

- **Native macOS app with Liquid Glass chrome** — Lightweight universal binary (Apple Silicon & Intel) with translucent vibrancy and instant startup.
- **Mind Maps** — Keyboard-driven branching (`Tab` / `Enter`), automatic curved layouts, color-coded branches, Lucide icons, and branch folding.
- **Diagrams & Flows** — Shapes, titled sections, sticky notes, Lucide icons, smart equal-spacing guides, quick-add branching, and elbow/straight/curved labeled connectors.
- **Wireframes** — Device frames (iPhone, Window, Tablet, Watch, Android, iPhone Duo) with centered placement previews and core UI components (buttons, inputs, tabs, dropdowns, checkboxes, radios, switches, sliders, progress bars, tables, avatars, and images).
- **Freehand Drawing** — Marker and highlighter pens with pressure-sensitive strokes and eraser.
- **Local-First Library & Safe Saves** — Folders, instant `⌘J` full-text search, Save As to external drives or NAS, atomic writes with `fsync`, and automatic local backups when a drive is offline.
- **Signed In-App Auto-Updater** — Automatic update checks and one-click in-app updates via GitHub Releases.

---

## Coming Next

- **Richer Wireframe Component Props & States** — Expanded per-component states (disabled buttons, mobile tab bars, richer table and form states, and fast keyboard toggles) so prototypes feel effortless.
- **Local AI & MCP Integration** — Connect local AI agents via Model Context Protocol (MCP) to generate mind maps, scaffold system diagrams, or iterate on wireframes directly against your local `.wcboard` files — always opt-in and local-first.
- **Homebrew Cask Tap** — One-line `brew install --cask whimsy` installation alongside the direct `.dmg` download (a ready-to-use cask template is already in [`Casks/whimsy.rb`](../Casks/whimsy.rb)).
- **Export & Sharing Polish** — High-DPI PNG/SVG export options, frame-by-frame wireframe exports, and cleaner print layouts.

---

## Share Feedback

Have an idea, shortcut request, or bug report? Open an [Issue](https://github.com/curiousanthony/whimsy/issues) or join the conversation in GitHub Discussions.
