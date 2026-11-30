-- user.db v8 (KataBox Arch, N1): each judged run's summary for the cost vs latency chart.
-- Released migrations are never edited; add a new file.

-- The first test's p99 and error rate (its p95 and the cost are already columns). Older rows
-- take them from the judgement they kept; NULL when it doesn't have them.
ALTER TABLE submissions ADD COLUMN p99_ms REAL;
ALTER TABLE submissions ADD COLUMN error_rate REAL;
UPDATE submissions SET
    p99_ms = CASE WHEN json_valid(results)
        THEN json_extract(results, '$.tests[0].p99_ms') END,
    error_rate = CASE WHEN json_valid(results)
        THEN json_extract(results, '$.tests[0].error_rate') END;
