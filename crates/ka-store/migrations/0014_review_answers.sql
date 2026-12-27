-- user.db v14 (KataBox Arch 1.1): what the user answered to a reviewer's questions (ADR 0041).
-- Add-only. Released migrations are never edited; add a new file. Times are UTC milliseconds.
--
-- One row per answered question. `design` is a fingerprint of what the simulator reads of the
-- design (moving a card or renaming it changes nothing); it is empty for the problem's own
-- questions, which are about the problem and stay answered. An answer never changes a score.
CREATE TABLE review_answers (
    problem_id TEXT NOT NULL,
    design     TEXT NOT NULL,
    question   TEXT NOT NULL,
    answer     TEXT NOT NULL CHECK (answer IN ('read', 'add', 'hosting', 'risk', 'forgot')),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (problem_id, design, question)
) STRICT;
