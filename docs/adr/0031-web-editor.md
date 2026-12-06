# ADR 0031: Edit and re-share in the web viewer (F5)

## Context
The web viewer (M13) opens a share link read-only: a canvas, live runs of the Sandbox presets and a card list. Someone
who gets a link and wants to suggest a change has to install the desktop app. The plan asks the viewer to edit a shared
design and share it again, with no accounts and no storage beyond the link. Runs stay desktop-only unless the wasm
build can run the simulator within budget.

## Decision
- **An Edit view** next to 2D and Iso. It shows the desktop's own library, canvas and inspector (the same components,
  by the viewer's path alias), so editing works and looks as on the desktop. The design lives in the page's editor
  store only. Nothing is saved: closing the tab drops the edits unless they went into a link or a download.
- **One design for every view:** the 2D and Iso views, the card list, Run, "Download .kbarch" and the new link all read
  the editor's current design, so an edit shows everywhere.
- **"Copy share link"** builds the link the desktop builds: the canonical `.kbarch` JSON (the same checks and serializer
  as Save, from the simulator compiled to wasm), compressed into `#v1.…`. The link points at the page it was made on,
  so a self-hosted viewer shares its own address. It also goes into the address bar (no reload). Without a clipboard
  the link shows in a field to copy by hand. A design too big for a link says so, as on the desktop.
- **Runs:** the wasm build already runs the Sandbox presets live within its size budget (JS 0.42 MB, wasm 0.35 MB
  gzip, against 1.5 MB and 2 MB), so Run stays, labelled as on the desktop ("Run", then "Run again"), and runs the
  edited design. Problems, tests and judging stay desktop-only.
- **No Guide in the web:** the inspector's "Learn more" and the library's "Open in the Guide" links are hidden there, by
  a small context the desktop leaves on. No other desktop behaviour changes.

## Consequences
- An edited design is only as safe as its link: the viewer has no account, storage or history across visits.
- A link made in the viewer opens in the desktop app like any other share link.
- Undo and redo work in the Edit view; keyboard wiring and the flavour picker come with the canvas.
