# ADR 0030: Open a design by dropping a `.kbarch` file (F4)

## Context
Opening a design takes the Open dialog or the recent files. Dropping a file on the window is quicker. M0 set
`dragDropEnabled: false` (review A3) so the library's drag and drop works: on Windows, HTML5 drag and drop inside the
webview only works with Tauri's own drag-and-drop handling off. The plan asks to revisit that setting so both work.

## Decision
- **`dragDropEnabled` stays `false`.** Turning it on hands every drop to Tauri, which breaks the library's HTML5 drags
  on Windows (Tauri's documentation says the same). So the file drop is handled in the page instead: with Tauri's
  handling off, WebView2 delivers a file dropped from the desktop as an ordinary HTML5 drop with a `File`. No
  `tauri.conf.json`, CSP or capability change.
- **Two kinds of drag, told apart by type:** a library drag carries the app's own type
  (`application/x-katabox-arch-item`) and lands on the canvas as before. A file from outside carries `Files`. A
  window-wide listener reacts only to `Files`: it shows a drop zone while dragging and opens the file on drop.
- **Rust reads it like a file from disk:** the UI hands over the file's name and text, never a path. `open_dropped`
  refuses anything that isn't named `.kbarch`, caps the size at the same 8 MiB as files from disk, and parses with the
  strict `.kbarch` reader. The UI also checks the name and size first, so a large or wrong file never crosses.
- **It opens unsaved:** the app never learns where the file came from (the UI may only name paths from a dialog or
  Recents), so Save asks where. An unsaved current design asks first, as Open does. A design made for a problem opens
  on that problem's page.

## Consequences
- A dropped file doesn't join the recent files, because the app has no path for it.
- If a later Tauri release lets the two kinds of drag work together on Windows, the window could take paths from
  Tauri's drop event instead. That would need this ADR revisited and a capability review.
