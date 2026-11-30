-- user.db v10 (KataBox Arch, N7): finished game-day drills. Released migrations are never edited; add a new file.

-- One row per finished drill: the seed and the actions replay it exactly; the score parts
-- are kept for the list and the best score.
CREATE TABLE gameday_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drill_id TEXT NOT NULL,
    seed INTEGER NOT NULL,
    actions TEXT NOT NULL,
    points INTEGER NOT NULL,
    notice_s REAL,
    mitigate_s REAL,
    error_share REAL NOT NULL,
    cost_month REAL NOT NULL,
    finished_at INTEGER NOT NULL
);
CREATE INDEX gameday_results_drill ON gameday_results (drill_id, finished_at);
