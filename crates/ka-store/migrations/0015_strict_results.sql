-- user.db v15 (KataBox Arch 1.1, ADR 0041): strict mode. Released migrations are never edited;
-- add a new file. `passed_at` is UTC milliseconds since the Unix epoch.

-- One row per problem whose strict mode was tried: when a design first survived the loss of
-- every part (NULL: not yet), and how many tries there were. It never touches a score.
CREATE TABLE strict_results (
    problem_id TEXT PRIMARY KEY,
    passed_at  INTEGER,
    attempts   INTEGER NOT NULL DEFAULT 0
) STRICT;
