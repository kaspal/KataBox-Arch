# Content

What the app ships besides code, packed by `ka-pack` into `content.db` (ADR 0008):

- `problems/<id>/`: practice problems (see `docs/problem-authoring.md`).
- `lessons/`: guided lessons, practice and growing systems, made from KataBox Mobile by `scripts/sync-lessons.mjs` (ADR 0040).
  Never edit them here; `lessons-overrides.json` holds the few words that differ on the desktop.

Check it with `cargo run -p ka-pack -- validate` (add `--run` to judge each reference and naive design).
