# ADR 0015: Progress export format v1 and automatic backups

## Context
U3 brings Settings → Data to Arch, as KataBox has it (KataBox ADR 0020 and 0037): export your progress to one file,
import it on another computer, and keep automatic backups. Arch's progress lives in `user.db` (submissions, problem
status, drafts, hints, runs, active days, read marks, estimates, quiz attempts, review cards, cost challenges and
settings). A file that crosses machines is untrusted input.

## Decision
- **One JSON file, `*.kbarch.json`, format `katabox-arch-export/v1`:**
  `{ format, exported_at (UTC ms), app_version, data }`. `data` has one list per kind, each optional (`serde(default)`):
  `settings`, `submissions`, `statuses`, `drafts`, `hints`, `runs`, `activity_days`, `reads`, `estimates`,
  `quiz_attempts`, `review_cards`, `challenges`. Records carry no local ids (a problem's best submission is found
  again on import). Designs and judgements stay text, exactly as stored. Written atomically (a temp file, then a rename).
- **What stays on this machine:** recent files (paths), installed packs (files under the data folder), the window's
  bounds, developer settings and every `backup.*` setting. Only allow-listed settings travel: the UI's allow-list
  (`settings::UI_SETTINGS`) without `dev.*`.
- **Import is strict:** a 32 MB cap (checked on the size and on the bytes read), the exact format string (a newer
  `katabox-arch-export/vN` gets its own error, `import_newer_format`), `deny_unknown_fields` at every level, ids from a
  safe alphabet, times between 1970 and 2100, days as `YYYY-MM-DD`, scores 0–100, known verdicts and read kinds, hint
  tiers 1–3, finite costs, and every design parsed like an opened `.kbarch` file. Any failure refuses the whole file
  (`import_invalid`, `import_too_large`) and nothing is written. The file is read and checked first and kept pending;
  the user sees what it holds and how many records already exist before anything merges.
- **Merge, in one transaction:** keyed records keep the newer one (settings, drafts, read marks by their time; review
  cards by their last day). Progress never goes back: a solved problem stays solved, the best score and the cheapest
  challenge cost only improve, the first-solved time only moves earlier. History (submissions, runs, estimates, quiz
  attempts) is added once, matched by its time. Importing the same file twice changes nothing.
- **Automatic backups:** the same export, written to a folder the user picks (a Rust dialog), when the app starts or
  exits (0.4.1) and a backup is due (every 1–90 days, default 7), or on "Back up now". Names are
  `katabox-arch-backup-YYYYMMDD-HHMMSS.kbarch.json` in UTC. Pruning keeps the newest N (1–100, default 5) and deletes
  **only** names that match that pattern exactly; the first backup writes a README that says so. A failure never
  blocks the start; its reason shows in Settings → Data. No migration: the backup settings are Rust-only keys in the
  existing `settings` table.
- **Paths:** the UI never names a path. Export, Import and the folder are picked in Rust dialogs; the UI only shows
  the chosen backup folder and the data folder (About), as text to copy.

## Consequences
- A new kind of record in `user.db` must be added to `ExportData` (an optional list, so v1 files still import) and to
  the validator; a breaking change becomes `katabox-arch-export/v2`, and v1 must keep importing.
- Export files hold the user's designs; they are the user's to keep. Nothing is sent anywhere.

**Update (1.0.0):** `katabox-arch-export/v3` adds `learning` (how far lessons, practice and growing systems are; migration
0013). v1 and v2 files still import. A merge keeps the newer place, the furthest step, the first finish and the best answers.
