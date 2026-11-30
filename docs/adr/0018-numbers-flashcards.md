# ADR 0018: Numbers flashcards (N2)

- Status: accepted (N2, 2026-11-30)

## Context
The numbers cheat sheet (43 figures, `numbers.toml`) was a page to read. N2 turns it into flashcards with spaced
repetition, a daily mini-deck on Home, and links from each card to the estimation drills that use the number.

## Decision
- **Cards are quiz questions.** A figure's card is quiz page `number:<figure-id>` with one question, so it flows
  through the existing review queue (ADR 0010) with no new table or migration.
  - The answer stays in Rust, as for every quiz.
  - `ka_core::numbers::number_card` builds the question: "Roughly how much: <label>?", with four options a factor
    of ten apart, and the figure's note as the explanation.
  - The right option's place comes from a fixed hash of the id, with no randomness.
  - Values are written for reading: three significant figures, grouped thousands, the unit.
- **The daily deck** (`numbers_deck`), at most five cards:
  - cards due for review come first (missed before), in review order;
  - then figures never answered, ordered by a hash of the local date and the id, so the order changes once a day.
  - A figure answered right the first time leaves the deck, as quiz questions do.
- **Drill links.** A drill may list the figures it uses (`figures = [...]` in its file); `ka-pack` refuses unknown
  ids. 69 of the 416 drills were tagged by reading them. A card links to the problems whose drills use it (the`n  estimation trainer for that problem).

## Consequences
- No `user.db` migration and no export-format change: answers are ordinary quiz attempts and review cards.
- A figure removed from the sheet later simply stops appearing; its review card is skipped like any removed`n  question.
