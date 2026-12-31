<div align="center">

<img src="src-tauri/icons/icon.png" alt="Whimsy app icon" width="96" height="96" />

# Whimsy

**For the creative minds.**

## Ideating isn't dead.

Designers, developers, engineers, founders, builders: everyone is prompting and shipping faster than ever. And the real bottleneck hasn't moved. It's still *clarity before you build*.

Describing a screen, a state machine, or a launch plan in a five-paragraph prompt is slow, and a lot gets lost in the wording. Putting what's in your head onto a canvas is still the fastest way to think it through.

That sketch isn't manual work done in isolation, either. Take a screenshot or an export and drop it into your AI agent (Cursor, Claude, Codex…) as clear visual context, so it builds what you actually meant instead of guessing. Native local AI and MCP support are on the [roadmap](docs/roadmap.md), so agents will soon read and edit your boards directly.

**Whimsy is a calm, offline macOS canvas for doing exactly that: mind maps, diagrams, wireframes, and freehand markup, all from the keyboard.**

[![Download for Apple Silicon Macs](https://img.shields.io/badge/Download_for_macOS-Apple_Silicon_.dmg-7b4fe0?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/curiousanthony/whimsy/releases/latest)

![macOS 13+](https://img.shields.io/badge/macOS-13%2B-eef2f6?style=flat-square&labelColor=eef2f6&color=3a4454)
![Apple Silicon only](https://img.shields.io/badge/Apple_Silicon-arm64-eef2f6?style=flat-square&labelColor=eef2f6&color=3a4454)
![100% Offline](https://img.shields.io/badge/Network-100%25_Offline-eef2f6?style=flat-square&labelColor=eef2f6&color=3a4454)

<br />

<img src="docs/media/showcase/whimsy-hero.gif" alt="Whimsy in action: branching a launch mind map from the keyboard, walking through a save-flow architecture diagram, sketching a mobile wireframe, then marking it up with the pen in drawing mode" width="100%" />

</div>

---

## Think it through. Then hand it off.

### For founders & builders: untangle a messy idea before you decide what to cut

The launch is in three weeks and the plan lives in twelve browser tabs and a half-written doc. Start from one node and branch the product, the story, the community, and release day with `Tab` and `Enter`, without leaving the keyboard. In a few minutes you can see what matters, what to cut, and what comes first. Then turn that clarity into a plan, or hand the mind map straight to your AI agent.

<img src="docs/media/showcase/01-mind-map.png" alt="A founder branching an Autumn Product Launch mind map in Whimsy: Product, Story & Launch, Community, and Release Day" width="100%" />

### For engineers & architects: see how a system actually works before writing a line of code

Before you touch the save path, you want to know what happens when the NAS is offline. Lay out the flow with titled sections, smart connectors, and labels on the branches, and drop a sticky note where the tricky guarantee lives. When it reads clearly to you, paste the diagram into Cursor or Claude as architecture context, so the code follows the design you settled on.

<img src="docs/media/showcase/02-architecture-flow.png" alt="An engineer mapping a local-first save flow in Whimsy, with sections, labelled branches for online and offline saves, and a sticky note" width="100%" />

### For product designers & makers: sketch the screen while the thought is still fresh

You know what the focus timer should feel like, right now. Put two iPhone frames on the canvas, drop in tabs, buttons, switches, and sliders from the keyboard, and link the session screen to its preferences. You can check the flow in minutes instead of polishing pixels, and hand the wireframe to a coding agent to scaffold the UI.

<img src="docs/media/showcase/03-wireframe-app.png" alt="A designer sketching a Focus Timer mobile flow in Whimsy: two iPhone frames linked by a Tap connector" width="100%" />

### For anyone thinking out loud: grab a pen and mark up the board like a whiteboard

Design review, async feedback, or just you, reconsidering yesterday's sketch. Press `H`, circle the Reset button that sits too close to Pause, highlight the line that matters, and draw an arrow to a handwritten note in the margin. Turn on shape recognition when a rough outline should snap into a clean shape. It's the whiteboard moment, saved on the board itself, and easy to screenshot for whoever builds next.

<img src="docs/media/showcase/04-drawing-mode.png" alt="A design review in Whimsy drawing mode: the Focus Timer wireframe marked up with a highlighter stroke, a red pen circle around Reset, an arrow to the handwritten note 'move reset to settings?', and the drawing toolbar showing pen, highlighter, eraser, selector, shape recognition, widths, and colours" width="100%" />

### For people tired of waiting on browser tabs: your boards live on your Mac, ready in an instant

You had the idea on the train, with no Wi-Fi. Whimsy opens straight into your boards: a native Liquid Glass macOS app that works 100% offline, with every board kept as a local file. Save them to your NAS, keep them in iCloud Drive or Dropbox, or sync them your own way. No account wall, no subscription between you and the idea.

<img src="docs/media/showcase/05-home-library.png" alt="The Whimsy home library showing recent boards with live thumbnails: the Focus Timer wireframe, the save-flow diagram, and the Autumn Product Launch mind map" width="100%" />

---

## Why it stays out of your way

- **Keyboard-first** — Branch, connect, sketch, and draw with shortcuts, so your hands stay on the keys while the idea is moving.
- **Native macOS** — Lightweight and quick to launch, with Liquid Glass window chrome and a crisp canvas.
- **Local files you own** — Boards live on your Mac or your NAS, with automatic local backups and no runtime network calls.
- **Updates itself quietly** — Install the `.dmg` once; later releases install from inside the app.

---

## Get Started

1. Download the latest Apple Silicon `.dmg` from [**Releases**](https://github.com/curiousanthony/whimsy/releases/latest).
2. Drag **Whimsy.app** into **Applications** and open it.
3. On first launch, if macOS asks about an unidentified developer, right-click **Whimsy.app** → **Open**.

> After your first install, Whimsy checks for signed updates automatically and updates in place.

---

## Explore More

| Guide | What's inside |
| --- | --- |
| [**Keyboard Shortcuts**](docs/shortcuts.md) | Every shortcut for mind maps, diagrams, wireframes, drawing, and navigation |
| [**Roadmap & Vision**](docs/roadmap.md) | What's shipped today and where Whimsy is headed next, including local AI and MCP |
| [**Local Files & Backups**](docs/storage.md) | Where boards live, Save As to a NAS, atomic saves, and offline recovery |
| [**Architecture**](docs/architecture.md) | Native macOS shell, Liquid Glass chrome, and the canvas engine |
| [**Development & Installation**](docs/development.md) | Building from source, running tests, signed updates, and Homebrew Cask setup |
