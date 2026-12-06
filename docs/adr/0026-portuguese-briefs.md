# ADR 0026: Brazilian Portuguese problem briefs

Supersedes the "Not yet in Portuguese" bullet of ADR 0014 for problem briefs, twists, game days and the story.
Guide entries are still English under the Portuguese UI.

## Context
ADR 0014 added pt-BR to the UI and to the short content (lessons, concept cards, checks, decision guides, glossary).
It left problem briefs (statements, hints, editorials) in English under the Portuguese UI, because they need new
`content.db` columns and many long documents. Twists, game days and story chapters were in the same state.

## Decision
- **Files:** a problem folder may have `statement.pt.md`, `hints.pt.md` and `editorial.pt.md` next to the English
  and Spanish ones. TOML texts get `_pt` twins on the line after their `_es` twin: `title_pt`, `teaches_pt`,
  test and request-type `name_pt` (`problem.toml`), twist `title_pt` / `brief_pt` and twist test `name_pt`
  (`twists.toml`), game-day `title_pt` / `brief_pt` / `runbook_pt` and alert / mitigation `name_pt`, and story
  `title_pt` / `intro_pt` / chapter `headline_pt` and change `title_pt` / `brief_pt`. They are all
  `serde(default)` and skipped when empty, so older files and packs still read and readers stay strict.
- **Checks (`ka-pack`):** a Portuguese statement or editorial must have the English file's sections, and
  `hints.pt.md` the same number of hints. `ka-pack coverage` lists every Portuguese twin the content lacks and fails
  when any is missing. A test keeps the shipped content at zero.
- **`content.db` schema 4:** `problems` gains `title_pt`, `teaches_pt`, `statement_pt`, `hints_pt` and
  `editorial_pt` (`''` / `'[]'` by default). The reader accepts schema 3 too (`CONTENT_SCHEMA_MIN`) and reads those
  columns as empty there, so a pack installed before 0.6.0 keeps working. Twist, game-day and story texts travel in
  the JSON documents they already live in.
- **App:** each DTO that has a Spanish text has an `Option` Portuguese twin. It is `None` when the content has none,
  and the UI's `pick(lang, en, es, pt)` shows the English then. A twist or chapter statement is Portuguese only when
  both its own text and the base problem's are, so a page never mixes two languages.
- **Translation:** machine-assisted, from English, with the fixed terminology in the PR (card, product and metric
  names stay in English; numbers are copied). The PR marks it for a native speaker's spot-check.

## Consequences
- New problems should add the three `.pt.md` files and the `_pt` twins; `ka-pack coverage` (and the test) says
  which are missing.
- Outage replays, flaw drills and Guide entries are still English under the Portuguese UI: they are the next step.
