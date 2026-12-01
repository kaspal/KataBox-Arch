# ADR 0020: "What if" twists (N4)

- Status: accepted (N4, 2026-11-30)

## Context
Solving a problem once teaches one shape of it. N4 adds two or three "what if" twists per problem. Each is one change
to the problem: ten times the traffic, a lost Region, half the budget, a new data rule, a provider outage, or a
sharper version of its own test. The player opens a twist after solving the problem, starting from their own
accepted design, and adapts it. All 170 problems get twists, verified like problems.

## Decision
- **A twist is data on its problem.** `content/problems/<id>/twists.toml` holds `TwistDef`s
  (`ka_core::twist`):
  - an id, titles and a short brief in EN and ES;
  - the change: `traffic_x`, `budget_x`, chaos added to every test, `residency` (a new rule, judged with no
    violations), replacement `tests`, and `pass` overrides.

  `apply_twist` turns the problem into a new `ProblemDef`, `<id>~<twist>`, so the judge, the seeds and the challenge
  code are unchanged. Each twist has a reference `twist-<twist>.kbarch`.
- **Checks (`ka-pack`):**
  - structure: 2–3 twists, unique ids, EN/ES text, a reference each;
  - `--run`: each reference is Accepted on every test of the twisted problem;
  - `seeds`: a line per twist, which must be 20/20.

  The authors also checked that the problem's original reference fails each twist, so that each twist asks for a real
  change. Where that check was reasoned rather than run, the report says so.
- **Storage:** twist references and their costs are `twist` docs rows in `content.db`, so the schema is unchanged.
  Progress is the problems' own (`problem_status` for `<id>~<twist>`).
- **Unlocking:** a twist opens once its problem is solved (`twist_locked` otherwise). It starts from the player's
  best accepted design of the problem (the draft). Twists are listed in the problem's brief, count toward a Twists
  badge group, and appear in N1's chart like any problem.

## Consequences
- 340 twist references are judged by `validate --run` and seeded by `seeds`. The full seed sweep takes hours on one
  machine.
- Authors found simulator limits that shaped which twists exist. They are listed in the N4 report. Among them:
  - `@primary` resolves only to SQL/NoSQL stores, so "lose a Region" can't be survived by cache-, stream- or
    lake-only designs;
  - a stream's backlog is capped at 100,000 messages with no property to raise it;
  - only the first test's cost is judged.

  Twists that couldn't pass honestly were replaced by another family, most often the residency rule.
- A twist can't loosen a test that has its own `pass`. Where a twist needed that, it replaces the tests.
