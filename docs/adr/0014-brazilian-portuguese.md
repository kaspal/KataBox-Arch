# ADR 0014: Brazilian Portuguese

## Context
Improvement I4 adds Brazilian Portuguese (pt-BR) as a third UI language and content language, as KataBox did
(KataBox ADR 0040). Arch's content is written in English and Spanish, field by field (`title` / `title_es`), and
the UI picks the Spanish twin when the UI language is Spanish.

## Decision
- **UI:** `i18n/locales/pt-BR.json` holds every key; `UI_LANGS` is `en`, `es`, `pt-BR`. A `pt-*` system language
  picks it at first start; Settings offers "Português (Brasil)" (every language is named in its own language).
  A test checks that the three locales have the same keys, that no value is empty, and that every translation keeps
  the English `{{placeholders}}` and `$t()` references (a new check that also covers Spanish).
- **Content:** a Portuguese twin is an optional field next to the Spanish one (`title_pt`, `caption_pt`,
  `summary_pt`, `q_pt`, `options_pt`, `why_pt`, `intro_pt`, `text_pt`, `label_pt`, `term_pt`, `definition_pt`),
  `serde(default)`, so older files and `content.db` rows still read and readers stay strict. Lessons, concept cards,
  lesson checks, decision guides and the glossary have it. `ka-pack` checks that a Portuguese option list has as many
  options as the English one; the house-style writer (`sample-format`, the recorder) writes each `_pt` line after its
  `_es` twin.
- **Content language:** `lib/lang.ts` maps the UI language to `en`, `es` or `pt`; `pick(lang, en, es, pt)` shows the
  Portuguese text where it exists and **the English text** otherwise. So Guide prose and problem briefs (statements,
  hints, editorials), which have no Portuguese yet, read in English under the Portuguese UI.
- **Not yet in Portuguese:** Guide entries (their prose lives in `content.db` columns per language) and problem
  briefs (85 statements, hints and editorials): both need new `content.db` columns and about 130 long documents.
  They are the next step for pt-BR; the fallback keeps the app whole meanwhile.
- **Translation:** machine-assisted, from English, with a fixed terminology (the brief in the 0.2.0 hand-back);
  numbers are copied, never re-derived. The PR marks it for a native speaker's spot-check.

## Consequences
- Rust has no UI-language type to extend: commands return every language and the UI picks.
- New content should add `_pt` twins; a missing one falls back to English rather than failing.
