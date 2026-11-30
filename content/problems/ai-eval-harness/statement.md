# Evaluation Harness at Scale

## The product

You run the evaluation harness of a team that ships an assistant built on a hosted language model. Every prompt change, tool change and model upgrade is scored against a set of test cases, and the scores go to a data warehouse, where dashboards compare one run with the next.

There are two kinds of evaluation:
- **Smoke tests.** Every pull request runs a few dozen quick cases in CI. An engineer is waiting for the result, and the CI job gives each case up to 30 seconds.
- **The nightly suite.** Every night a scheduled job runs the full suite, about 200,000 cases, against the current version. The team reads the report in the morning; nobody waits for any single case. Engineers in other time zones keep opening pull requests while it runs.

Both kinds of evaluation use the same company account with the Claude API, which allows 4,000 requests and 2,000,000 tokens a minute in real time.

**Scaled time.** The real nightly suite runs for hours. The simulator runs minutes, so the problem is scaled down: the suite's cases arrive for two minutes, and "ready for the morning report" becomes a p95 of 30 seconds from queued to scored. The per-minute limits and the CI traffic are kept at their real size.

## What you must meet

| Goal | Target |
| --- | --- |
| Smoke tests | 4 cases/s |
| Nightly suite | 60 cases/s while it runs |
| p95 (smoke: the answer; suite: from queued to scored) | 30,000 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost or dead-lettered suite cases | none |
| Budget | $135,000 per month |

The p95 is taken over both kinds together. The monthly cost is judged on the visible test, the same rule as every other problem.

## The traffic

- **A CI smoke test case** (4 a second). The CI runner (the Client card) calls an App Server, which sends the case to a Model Inference card, writes the score to the warehouse and answers. A smoke case is about 600 tokens in (1,500 at p95) and 150 out (400 at p95). The answer can take several seconds, so set the Client's Timeout to 30,000 ms.
- **A case from the nightly eval suite** (60 a second while the suite runs). A Scheduler publishes each case to a Queue. A Worker takes it, sends it to a Model Inference card, and writes the score to the warehouse. A suite case is about 1,200 tokens in (3,000 at p95) and 250 out (700 at p95). It is marked as work that can wait, so the batch API may serve it; a smoke case is not, and a batch-mode call for it fails.

The Model Inference card's "Requests per minute limit" and "Tokens per minute limit" are your account's limits, 4,000 and 2,000,000: the simulator applies them to every Claude API card (the Inspector shows them, read-only). A call past them is refused with an HTTP 429. A Worker keeps its slot for the model call and the warehouse write. A warehouse write holds one of the warehouse's slots for about 300 ms.

When a Worker's call fails, the Queue tries the case again after a backoff, up to its "Maximum retries". A case that fails every retry goes to a Dead-Letter Queue if one is wired to the Queue; otherwise it is lost. Either way it was never scored, so the judge counts it: none is allowed.

## The tests

One test is visible. You can run it as often as you like:

- **A short eval run during the working day**: CI smoke tests, plus a small suite run (6 cases a second), for two minutes.

Two more tests are hidden, and you see only their names: **The full nightly suite** and **The full nightly suite on a slow provider night**. Your design has to pass all three.
