# Phase 0 prototypes

Static HTML/CSS prototypes for reviewing the look and interactions of the offline Whimsical clone. Figma is dropped. These files are design artifacts, not app code: no framework, no build step, no network.

## Open

Double-click `index.html`. It links to every screen:

| File | What it shows |
|---|---|
| `lofi-board-chrome.html` | Low-fi wireframe of the board chrome: window, title bar, optional board list, left toolbar, context bar, zoom cluster |
| `lofi-toolbar.html` | Low-fi toolbar per mode (Diagram, Wireframe, Drawing), tool flyouts, icon picker, All tools |
| `lofi-mode-switcher.html` | Low-fi new-board "Start with" choice and switching modes on an existing board |
| `hifi-canvas.html` | Higher-fi canvas with a wireframe (phone frame) and a mind map, Whimsical look with a light Liquid Glass touch |

Interactions: click tools and mode icons, or press `W` (wireframe mode), `Q` (back to diagram), `H` (drawing), `X` (icon picker), `/` (All tools), `Esc` (close). On the canvas, click the wireframe or the mind map to move the selection, and use "Glass: dark/light" to compare glass styles.

The Dinsical font (`assets/`) is Whimsical's own typeface, licensed under the SIL Open Font License (`assets/OFL-Dinsical.txt`).
