# ADR 0017: Run summaries and the cost vs latency chart (N1)

- Status: accepted (N1, 2026-11-30)

## Context
N1 shows each problem's judged runs on cost against latency, next to the reference and naive designs, with the
budget and the p95 limit. It is the base for twists (N4) and story mode (N8). Submissions already stored each run's
cost, first-test p95 and verdict, and its full judgement as JSON. The reference's cost and p95 were already columns
of `content.db`.

## Decision
- **user.db migration 0008** adds `p99_ms` and `error_rate` to `submissions` (the first test's), filled from each
  stored judgement. A run whose judgement lacks them keeps NULL. New submissions write them.
  - The progress export format stays v1: an imported submission's columns are derived from its judgement the same
    way.
- **The designs' points:** `ka-pack build` measures the reference and naive designs on each problem's first test and
  writes them as `docs` rows of kind `points` (`ProblemPoints`).
  - The content.db schema is unchanged on purpose. An installed pack keeps its own content.db at the schema it was
    installed with, and the reader accepts only its exact schema, so a schema bump would hide every installed pack's
    problems after an upgrade.
  - Packs and outage replays have no points; their charts show your runs only.
- **The `trade_off` command** returns:
  - every run;
  - the first test's limits (p95, p99 and error rate) and the budget;
  - the designs' points, **only once the problem is solved**, since they would give the answer away.
- **The chart** (`TradeOffChart`) is plain SVG, replacing the uPlot canvas chart:
  - passed runs are dots and failed runs crosses; the cheapest passed run is ringed "Best";
  - the reference is a star and the naive design a square;
  - the budget and the p95 limit are dashed lines, and the p95 axis turns logarithmic when the points span more than
    20×;
  - every mark has a title, and the same numbers are in a table.
- **Where it shows:**
  - on the problem's Brief from the first run (before: only after solving, accepted runs only);
  - in Progress › History, for any problem you have run, picked from a list.

## Consequences
- Tests:
  - migration backfill (`migration_8_fills_run_summaries_from_the_stored_judgement`) and the usual every-version
    upgrade test;
  - `trade_off` in `ka-app`, points rows in the `ka-pack` build test;
  - the chart's unit tests, the Brief and History component tests.
- N4 twists will add their runs to the same chart.
