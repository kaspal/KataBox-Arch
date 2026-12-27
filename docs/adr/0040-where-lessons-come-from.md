# ADR 0040: Where the lessons come from

- **Status:** accepted (L1 of the lessons run, 2026-12-26)
- **Relates to:** ADR 0006 (simulation model), ADR 0008 (content formats), ADR 0012 (a vendored neighbour), ADR 0037 (the living diagram)

## Context

KataBox Mobile has 80 guided lessons, 68 practice tasks and 16 systems that grow, written over Arch's own parts and measured
with Arch's own simulator. The desktop shall teach the same things. Two copies of the texts, each corrected on its own, would
drift apart within weeks.

## Decision

- **One source: KataBox Mobile.** A mistake in a text is corrected there and comes over with the next sync.
  `content/lessons-overrides.json` holds the few words that must differ on the desktop, each with its reason (today: the
  colours of the balls in one step).
- **`scripts/sync-lessons.mjs <commit>`** takes the content at an exact commit with `git archive`, runs Mobile's own compiler,
  and writes
  - `vendor/katabox-mobile/`: the sources and the compiler as they were, with `VERSION` (commit, date, checksums);
  - `content/lessons/`: finished files. Numbers stand in their places, cards are ready to show, and every state of a scene is
    written out in full. So Arch needs no second reader of Mobile's notation.
- **Neither folder is edited by hand.** `pnpm lessons:check` compares both with their checksums and is part of the usual checks.
- **`ka-pack` reads the files strictly** (`ka-core::lessons`, unknown words are refused) and checks them: ids and links
  resolve, one answer is right, both languages are there, each picture names only parts, wires and drawings that exist.
- **They live in the `docs` table of `content.db`** (kinds `lesson`, `task`, `blueprint`, `lesson_index`, `lesson_covers`,
  `lesson_run`), so its schema stays as it is. Pages are read when they are opened; lists carry one picture for each card.
- **The numbers are proven here.** `ka-pack lessons --check-runs` repeats all stored runs (905 today) with this repository's
  simulator and compares every figure. A change to the simulator that moves one of them is found by it; then the runs are made
  again in Mobile. A number is never adjusted by hand.
- **Only what Arch has a place for comes over.** The compiler copies fields by name, and `scripts/lib/lessons-scope.mjs` leaves out the
  pictures and runs of "Break it", "Follow one request" and "Look inside", with a test (added in 1.0.1).
- **Not taken over:** Mobile's component cards (Arch has the Guide), its sums (Arch has the estimation drills) and its numbers
  page. Links to them are left out. Its four decision guides that Arch lacked are written anew in `content/decide/`.
- **Languages:** English and Spanish, as in Mobile. With the Portuguese interface they behave as other texts that are not
  translated yet: English.
- **Licence:** CC BY-SA 4.0, like all of `content/`; same author.

## Consequences

- About 9 MB of text more in the repository, half of it stored runs. The installer grows by the finished files only.
- To bring over a newer version: `node scripts/sync-lessons.mjs <commit>`, then `cargo run --release -p ka-pack -- lessons
  --check-runs`, then look at the pictures that changed.
- The script needs KataBox Mobile next to this repository (or `--repo`), with its packages installed. `--check` does not.
