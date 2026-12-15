# Phase 0 prototypes

Static HTML/CSS prototypes for reviewing the look and interactions of the offline Whimsical clone. Figma is dropped. These files are design artifacts, not app code: no framework, no build step, no network.

## Open

Double-click `index.html`. It links to every screen:

| File | What it shows |
|---|---|
| `lofi-board-chrome.html` | Low-fi wireframe of the board chrome: window, title bar, back to Home, left toolbar, context bar, zoom cluster |
| `lofi-toolbar.html` | Low-fi toolbar per mode (Diagram, Wireframe, Drawing), tool flyouts, icon picker, All tools |
| `lofi-mode-switcher.html` | Low-fi new board (plain empty board, no "Start with", as decided) and switching modes on an existing board |
| `hifi-canvas.html` | Higher-fi canvas with a wireframe (phone frame) and a mind map, light Liquid Glass by default; drawing as its own mode (H enters, Q/Esc exit, toolbar swaps); icon from X follows the cursor until click |
| `home.html` | Higher-fi Whimsical-style home: recent boards with thumbnails, folders inside the app, global search, New board, a board on the NAS shown offline with Relink, board info panel with the path and Save as… |

Interactions: click tools and mode icons, or press `W` (wireframe mode), `Q` (back to diagram), `H` (drawing mode), `Q` or `Esc` (leave drawing or wireframe mode), `X` (icon picker), `/` (All tools), `Esc` (close). On the canvas, click the wireframe or the mind map to move the selection, and use "Glass: light/dark" to compare (light is the default and the chosen style). Press `X`, pick an icon, move the mouse and click to place it.

The Dinsical font (`assets/`) is Whimsical's own typeface, licensed under the SIL Open Font License (`assets/OFL-Dinsical.txt`).

## Home screen (`home.html`)

Click a board to open it on the canvas, the … button or right-click for Board info (path, location, Save as…), folders in the sidebar or the folder cards to filter, and type in the search field (or ⌘J) to search board names and content. "Save as…" in the prototype toggles the demo board between the app library and the NAS.

Updated 15 Dec 2026 with Anthony's decisions.
