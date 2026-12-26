# Where this folder comes from

Copied from `katabox-mobile`, `src/stage/`, at commit
`5c1f2fb` (0.9.0), 2026-12-25. Same author and licences (MIT OR Apache-2.0).

**This copy is the source from now on.** Change the canvas stage here; KataBox desktop vendors
it with `scripts/sync-stage.mjs`, and KataBox Mobile is to vendor it from here too.

Differences from the copied files:

- Brought over later from `fcdd57d` (1.0.0-rc.1): `arrange.ts` (names keep off blocks, the search
  stops early), `draw.ts` (the floor picture is kept while pieces move, looks drawn once are not
  kept) and `verify.ts` (two more checks). Left there: the reel, the clips, `nearest`, `role`.
- New here: the themes Blueprint, Paper high contrast and Ink high contrast (`MARKS`), a theme
  change in the middle of a move, `overview`, and `scale` in `configure`.
- `index.ts` is new: the public entry `@katabox/stage/canvas`.
- `canvas.test.ts` holds the renderer's own tests from mobile's `tests/stage.test.ts`. The
  tests there that need topics and scene builders moved to KataBox, with the builders.
