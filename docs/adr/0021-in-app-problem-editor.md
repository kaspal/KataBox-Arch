# ADR 0021: In-app problem editor (N5)

- Status: accepted (N5, 2026-11-30)

## Context
Packs (ADR 0013) let anyone share problems, but writing one meant a repository checkout, TOML files and the `ka-pack`
command line. N5 lets a user write a problem in the app and export it as a `.kbpack` that anyone can install from
Settings → Content packs. No Developer setting is needed, and the result is checked exactly like a built-in problem.

## Decision
- **A draft is data, not TOML.**
  - `ka_core::author::ProblemDraft` holds:
    - the brief, the hints and the editorial in English and Spanish (ADR 0014: briefs stay EN/ES);
    - the numbers (`Nfr`, error limit);
    - request types and tests;
    - the reference and naive designs.
  - The editor offers only presets the simulator understands:
    - **Routes** (`RoutePreset`): read through an optional cache, write, queued work, file from object storage, model call.
    - **Tests** (`DraftTestKind`): normal traffic, a spike, a card killed, a card slowed, a region lost. Chaos starts at
      20 s, as in the Sandbox presets.
  - `ProblemDraft::to_def()` turns a draft into an ordinary `ProblemDef`. There is no second problem format.
- **Drafts live in the data folder** (`authoring/<id>.json`, at most 4 MB each), not in `user.db`. There is no migration.
  - Rust checks every save:
    - the id is a problem id that no built-in problem uses;
    - both designs pass the `.kbarch` reader;
    - the numbers are in range;
    - there are 1–12 request types and 1–10 tests.
  - Designs come from the canvas (the design open in the Sandbox, sent with the draft and checked by Rust) or from a
    saved `.kbarch` file picked in Rust's Open dialog. The UI never names a path.
- **Verify is `ka-pack`.**
  - `ka_pack::author::verify` writes the draft as a normal problem folder in a scratch folder (`authoring/.work/<id>`).
  - It then runs the same code as `validate --run`, `seeds` and `challenge`:
    - the structure and both languages;
    - the judged rule: the reference is Accepted on every test, and the naive design fails a hidden one;
    - 20 seeds for both;
    - the half-cost search.
  - Issues come back as sentences.
- **Export is `ka-pack` too.**
  - `ka_pack::author::pack` checks every picked draft again and writes the `.kbpack` with the existing writer.
  - The path comes from Rust's Save dialog. `min_app` is the running app's version.
  - The pack installs through the existing import path, which checks it once more.
- **The UI** (`/author`, `/author/$id`) is reached from Problems ("Write your own") and the command palette.
  - It says what is missing in words before Verify: names, briefs, shares adding up to 100%, a hidden test, both designs.
  - Every string is in English, Spanish and pt-BR.

## Consequences
- An author can only build what the presets express. Hand-written folders and `ka-pack` remain for anything richer
  (custom routes, curves, several chaos events).
- Verify runs about 40 judgements plus the challenge search off the UI thread. That takes a few seconds on a large draft.
- No new dependency, no `user.db` change, no CSP or capability change.
