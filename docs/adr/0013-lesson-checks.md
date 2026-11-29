# ADR 0013: Lesson checks in samples

## Context
The 0.2.0 lessons (37 samples) teach one mechanism each with measured numbers. Improvement I1 asks that every
lesson end with two multiple-choice questions, and that missed ones join the existing spaced-review queue
(ADR 0010). Samples (ADR 0008) had no place for questions. The lesson recorder (L0) needed no format change.

## Decision
- **Format:** `SampleDef` gains an optional `quiz` list, written as `[[quiz]]` tables after the last `[[step]]` in
  `sample.toml`, in exactly the Guide/pattern quiz format (question, 3–4 options, answer index, explanation, all in
  English and Spanish). It is optional in the type (`serde(default)`, omitted when empty), so older `sample.toml`
  files and the `content.db` rows written before it still read; the reader stays strict (`deny_unknown_fields`).
- **Rules (`ka-pack`):** every sample has exactly **two** questions (`LESSON_QUIZ_LEN`); concept cards, which use the
  same format, have none (their kind's Guide entry has the quiz). The usual checks apply: the answer among the
  options, no repeated option, the same count in both languages.
- **Ids:** `sample:<id>:<n>` (n = 1 or 2). `split_question_id` accepts the `sample` kind with its own length
  (`quiz_len`). The answer stays in Rust (`answer_quiz`), and a miss enters the review queue as any question does;
  no `user.db` change.
- **UI:** a "Check yourself" button on the lesson page opens the two questions in a dialog; it is highlighted once
  the last step is reached (which also marks the lesson played, the learning-path item `sample:<id>`).
- **Recorder:** the draft carries the quiz through Load and Export unchanged; `sample-format` writes it in the house
  style.

## Consequences
- Content without a lesson check fails `ka-pack validate` (and the app's `build.rs`).
- A question about a lesson can only use numbers its captions state.
