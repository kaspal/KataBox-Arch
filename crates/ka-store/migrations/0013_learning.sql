-- user.db v13 (KataBox Arch, the lessons): how far lessons, practice and growing systems are.
-- Add-only. Released migrations are never edited; add a new file. Times are UTC milliseconds.
--
-- One row per page the user opened. `step` is where to go on (a lesson's step, a system's size),
-- `reached` the furthest one, whose questions are not asked again. `done_at` is the first time it
-- was finished and never goes away. `best` is the most right answers in its questions.
CREATE TABLE learning (
    kind       TEXT NOT NULL CHECK (kind IN ('lesson', 'task', 'blueprint')),
    id         TEXT NOT NULL,
    step       INTEGER NOT NULL DEFAULT 0 CHECK (step >= 0),
    reached    INTEGER NOT NULL DEFAULT 0 CHECK (reached >= 0),
    done_at    INTEGER,
    best       INTEGER CHECK (best >= 0),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (kind, id)
) STRICT;
