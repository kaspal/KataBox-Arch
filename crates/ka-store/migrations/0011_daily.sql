-- user.db v11 (KataBox Arch, F3): days the daily kata was done. Released migrations are never
-- edited; add a new file. Times are UTC milliseconds since the Unix epoch.

-- One row per local day the kata was finished, with what it asked for that day (the pick
-- depends on the content, so the row keeps it) and, for a timed kata, the clock's time.
CREATE TABLE daily_days (
    day        TEXT PRIMARY KEY,
    problem_id TEXT NOT NULL,
    twist_id   TEXT,
    drill      TEXT,
    done_at    INTEGER NOT NULL,
    seconds    INTEGER CHECK (seconds IS NULL OR seconds >= 0)
) STRICT;
