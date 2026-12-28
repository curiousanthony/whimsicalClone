# Local Files, Library & Safe Saves

Whimsy stores every board as a plain local file on your Mac. There is no cloud database and no network requirement at runtime.

---

## Where Boards Live (macOS)

By default, Whimsy keeps its library in:

```text
~/Library/Application Support/com.curiousanthony.whimsicalclone/
```

*(The bundle identifier and `.wcboard` file extension are kept stable across rebrands so existing boards continue opening seamlessly.)*

| Path | Purpose |
| --- | --- |
| `library/<id>.wcboard` | Default location for newly created boards. |
| `index.json` (+ `index.json.bak`) | Library index storing board metadata (id, name, folder, file path, thumbnail, content hash, timestamps, trash state) and folders. |
| `backups/<id>.wcboard` | Local backup of the last saved version of **every** board, including boards stored on a NAS or external drive. |
| `thumbnails/<id>.png` | Cached Home screen thumbnails. |

---

## Moving, Exporting & Importing Boards

- **Save as…** writes the board to any folder you choose (for example a NAS share, iCloud Drive, or Dropbox) and points the library index at the new location. The board keeps its name, folder, thumbnail, and dates.
- **Export…** writes a standalone `.wcboard` copy while leaving the original board where it is.
- **Import…** adds a copy of any `.wcboard` file into your local library.

---

## Atomic Saves & Crash Safety

Every save is performed atomically in Rust (`src-tauri/src/fsops.rs`):

1. Write to a temporary file in the same folder.
2. `fsync` the temporary file.
3. Atomically rename it over the destination file, then `fsync` the parent folder.

The local backup is written first, followed by the real board file. A crash, sudden power loss, or NAS disconnect mid-save leaves the previous valid file intact, and leftover temporary files are cleaned up on the next launch.

---

## Offline Drives & NAS Recovery

If a board's folder can't be reached (for example, your NAS is disconnected):

- Its card stays visible on the Home screen, dimmed, with **Unavailable: NAS offline** or **File not found**, alongside **Retry** and **Relink…** actions.
- Reachability checks run on a background thread with a 3-second timeout so a slow or hung network mount never freezes the app.
- Opening an unreachable board opens its local backup so you can keep working. Autosave shows **Not saved: location unavailable** and automatically retries every 5 seconds until the drive returns.

---

## Autosave & Thumbnails

- Edits autosave **0.5 seconds** after your last change, and again when leaving a board or closing the window.
- Home thumbnails refresh in the background **2.5 seconds** after a save (and when leaving a board), **only when the content hash has changed**.
