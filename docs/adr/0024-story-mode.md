# ADR 0024: Story mode (N8)

- Status: accepted (N8, 2026-11-30)

## Context
N8 adds a guided arc, "From 100 users to 100 million". The player grows one product over eight chapters, each from
their own design of the chapter before, with a lesson before each chapter and a game day after it. It has to fit what
exists: problems and the judge, twists (ADR 0020), game days (ADR 0023) and lessons. It should add no new judging
rules and no `content.db` schema change.

## Decision
- **A chapter is a twist of one base problem.** `content/story/story.toml` names a base problem (url-shortener). Each
  chapter carries:
  - a `TwistDef`, its "change": traffic and budget multipliers, chaos, residency, replacement tests and pass
    overrides;
  - a headline;
  - an optional lesson (sample id) and an optional game day (drill id).

  `chapter_problem` applies the change with `apply_twist`, names the problem `story--<chapter>` and drops the base's
  own twists. There is no second problem format, and the judge is unchanged.
- **Each chapter has a reference** (`content/story/<chapter>.kbarch`). `ka-pack` checks:
  - structure: the base exists, chapters are numbered 1..n, ids are unique, text is in EN/ES, and the lessons, game
    days and references exist;
  - `--run` and `ka-pack story`: each reference is Accepted on every test of its chapter on 20 seeds, and from chapter
    2 on, the previous chapter's reference fails the chapter, so every change calls for a new design.

  `content.db` stores the story as a `story` docs row and each reference with its cost as a `story-ref` row, so the
  schema is unchanged.
- **Progress is the problems' own.** A chapter's state comes from `problem_status` for `story--<chapter>`, so no
  migration is needed. A chapter opens when the one before is solved; otherwise the error is `chapter_locked`. It
  starts from the player's best design of the chapter before, the way a twist starts from the base. Its brief puts
  the chapter's story before the base statement.
- **UI:**
  - a chapter map on Home: numbered stops, each with its state in words, and "Continue: chapter N";
  - `/story` lists the chapters with the lesson before each (watched or not), its state and best score, an open
    button that says where the chapter starts from, and the game day after it (offered once the chapter is solved).

  Strings are in English, Spanish and pt-BR.

## Consequences
- Every chapter is relative to the base, not to the chapter before. "Lose a Region" in chapter 5 is not tested again
  in chapter 6. The story reads as one arc, while each chapter tests its own change; cumulative chapters would need
  each reference to carry every earlier change and were left out.
- With default settings, one Go App Server serves about 4,600 requests a second, so the early chapters' "one server
  won't be enough" wouldn't hold. Their references use small servers (`concurrency` 12, about 880 a second each);
  chapter 4's goes back to the default. The launch and first-article budgets were raised ($420, $630) to fit the
  smallest PostgreSQL designs.
- A new story is content only: a `story.toml` and its references.
- No migration, no new dependency, no CSP or capability change.
