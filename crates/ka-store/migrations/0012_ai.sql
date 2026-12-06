-- user.db v12 (KataBox Arch, A9): AI review history. Add-only. Released migrations are never
-- edited; add a new file. Times are UTC milliseconds since the Unix epoch.
--
-- No API key is ever stored here: keys live in the OS keychain (ADR 0034). These rows hold only
-- validated model output, the user's own follow-up and interview words, and token counts.

-- Reviews and explanations, cached per (prompt version, provider, model, design hash, problem,
-- run, language, feature): `cache_key` is the sha256 of those parts.
CREATE TABLE ai_responses (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    cache_key      TEXT NOT NULL UNIQUE,
    feature        TEXT NOT NULL CHECK (feature IN ('review', 'explain')),
    provider       TEXT NOT NULL,
    model          TEXT NOT NULL,
    prompt_version INTEGER NOT NULL,
    problem_id     TEXT,
    design_hash    TEXT NOT NULL,
    run_ref        TEXT,
    lang           TEXT NOT NULL,
    output         TEXT NOT NULL,
    input_tokens   INTEGER NOT NULL DEFAULT 0,
    output_tokens  INTEGER NOT NULL DEFAULT 0,
    created_at     INTEGER NOT NULL
) STRICT;
CREATE INDEX ai_responses_latest ON ai_responses (feature, problem_id, design_hash, created_at);

-- A follow-up thread on one of a review's three questions: at most six turns.
CREATE TABLE ai_threads (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    response_id INTEGER NOT NULL REFERENCES ai_responses (id) ON DELETE CASCADE,
    question    INTEGER NOT NULL CHECK (question BETWEEN 0 AND 2),
    created_at  INTEGER NOT NULL,
    UNIQUE (response_id, question)
) STRICT;

CREATE TABLE ai_thread_turns (
    thread_id  INTEGER NOT NULL REFERENCES ai_threads (id) ON DELETE CASCADE,
    n          INTEGER NOT NULL CHECK (n BETWEEN 1 AND 6),
    role       TEXT NOT NULL CHECK (role IN ('user', 'ai')),
    text       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (thread_id, n)
) STRICT;

-- AI interviews: 45 minutes in five phases, at most 40 interviewer questions, then the judge's
-- submission and an AI debrief. `pauses` is a JSON list of [from, to] times.
CREATE TABLE ai_interviews (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    problem_id    TEXT NOT NULL,
    provider      TEXT NOT NULL,
    model         TEXT NOT NULL,
    lang          TEXT NOT NULL,
    started_at    INTEGER NOT NULL,
    ended_at      INTEGER,
    paused_ms     INTEGER NOT NULL DEFAULT 0 CHECK (paused_ms >= 0),
    pauses        TEXT NOT NULL DEFAULT '[]',
    phase         TEXT NOT NULL,
    submission_id INTEGER,
    debrief       TEXT,
    input_tokens  INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE ai_interview_turns (
    interview_id INTEGER NOT NULL REFERENCES ai_interviews (id) ON DELETE CASCADE,
    n            INTEGER NOT NULL CHECK (n BETWEEN 1 AND 81),
    role         TEXT NOT NULL CHECK (role IN ('user', 'ai')),
    phase        TEXT NOT NULL,
    text         TEXT NOT NULL,
    highlight    TEXT NOT NULL DEFAULT '[]',
    design_hash  TEXT,
    design       TEXT,
    created_at   INTEGER NOT NULL,
    PRIMARY KEY (interview_id, n)
) STRICT;

-- Tokens used so far, per provider and model (shown in Settings › AI; not exported).
CREATE TABLE ai_usage (
    provider      TEXT NOT NULL,
    model         TEXT NOT NULL,
    requests      INTEGER NOT NULL DEFAULT 0,
    input_tokens  INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (provider, model)
) STRICT;
