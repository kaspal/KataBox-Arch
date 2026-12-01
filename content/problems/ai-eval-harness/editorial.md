# Editorial

## Where the load goes

Start with the tokens. A smoke case is about 600 + 150 = 750 tokens, so 4 a second is about 4 × 750 × 60 = 180,000 tokens a minute: under a tenth of the account. A suite case is about 1,200 + 250 = 1,450 tokens, so the full suite at 60 a second is about 60 × 1,450 × 60 ≈ 5,200,000 tokens a minute by the means (more in practice, since the long cases pull the average up): over two and a half times the account's 2,000,000. In real time the account's bucket, which starts with one minute's allowance, is empty well within the first minute of the suite, and from then on it refuses calls from both kinds of evaluation.

Next, who waits. An engineer waits for a smoke test, so smoke cases need real time. Nobody waits for a single suite case: it only has to be scored before the morning report. That is exactly the work the batch API is for: half the token price, and no per-minute limit.

Then the capacity you own. A suite case holds a Worker slot for about 1.1 s to the first token, about 0.24 s to read 1,200 tokens, about 2.5 s to write 250 tokens at 100 tokens a second, and about 0.3 s for the warehouse write: about 4.1 s. At 60 cases a second that is about 250 slots busy. On a slow provider night every call takes 2 s longer, about 6.1 s, so about 370 slots. The warehouse gets about 64 writes a second (suite and smoke) of about 0.3 s each: about 19 of its slots busy, and a ClickHouse instance has 8.

## The reference design

The smoke path: CI runners (Timeout 30,000 ms) call a Go App Server (2 instances), which calls a Claude API card in real time and writes the score to the warehouse.

The suite path: an Airflow Scheduler publishes each case to an Amazon SQS Queue, wired to a Dead-Letter Queue. Celery Workers, 6 instances with a Concurrency per instance of 64 (384 slots), consume it, call a second Claude API card with "API mode" set to "Batch (cheaper, slower)", and write the score to the warehouse.

The warehouse is ClickHouse with 4 instances (32 slots).

On the visible test it costs about $82,243 per month, 61% of the budget: $33,162 for the real-time card (the smoke tests), $47,482 for the batch card (the short suite run), $1,000 for ClickHouse, $420 for the Workers, $140 for the App Server, $20 for the Scheduler and $19 for SQS. The p95 is about 8.0 s, with no errors.

Each prop changed from its default has a reason:
- **Two model cards.** The smoke tests keep the real-time account to themselves, and the suite never touches it. A suite case on the batch card skips the per-minute limits; a smoke case there would fail, because it isn't marked as work that can wait.
- **API mode: Batch** on the suite's card. No per-minute limit, and half the token price.
- **Workers: 6 instances, Concurrency per instance 64.** 384 slots for about 250 busy on a normal night and about 370 on a slow one. A Worker slot mostly waits on the model, and up to 8 times the default concurrency costs nothing extra, so the instances are what you pay for. With 5 instances the slow night reaches a p95 of about 33.8 s, and with 4 about 53.4 s, against 30 s.
- **Warehouse: 4 instances.** About 19 slots busy of 32. With 1 instance the writes queue past what the warehouse can hold, and the full suite fails with about 8.3% errors. With 2 the suite is scored, but its p95 reaches about 39.7 s.
- **CI runners' Timeout: 30,000 ms.** The CI job gives each case 30 s; with the default 5 s, the longest smoke answers would be cut off (about 2.7% errors on the visible test).

"The full nightly suite" runs the suite at 60 cases a second next to the CI traffic, for two minutes. The Workers are about 73% busy, the warehouse about 64%, and the batch card has no limit to hit. The smoke tests don't notice. The p95 is about 8.6 s, with no errors and nothing lost or dead-lettered.

"The full nightly suite on a slow provider night" adds 2 s to every model call, on both cards. The Workers are about 98% busy, so some cases wait in the Queue for a slot, and the p95 rises to about 16.6 s, still well under 30 s. There are no errors.

For the cost challenge there is no target: the search found nothing cheaper than the reference by a useful margin (its best proof cost 100% of it). Tokens are 98% of the bill.

## Why the first try breaks

A common first try sends both kinds of evaluation through one real-time Claude API card: the App Server and the Workers both call it. Everything else is the same as the reference. On the visible test it costs about $129,725, 96% of the budget, because the short suite run pays the full token price. It passes, with the same p95 of about 8.0 s: a suite run of 6 cases a second fits in the account.

The full nightly suite breaks it. The account's minute of tokens is gone early in the run, and the provider refuses calls with 429s, from both paths:
- The smoke tests fail. The test ends with about 3.3% errors, and every one of them is a smoke case: smoke tests are only about 6% of the calls, so roughly half of the CI runs that night see failures that have nothing to do with their code.
- The suite cases fail too. The Queue retries them, but the account refills at its real rate, far below the suite's demand, and cases run out of retries and are dead-lettered: cases that were never scored.

The slow night fails the same way, with about 3.5% errors.

Half-fixes don't pass either:
- **A second real-time card for the suite** keeps the smoke tests safe, but the suite alone is still over two and a half times the account: its cases run out of retries and are dead-lettered.
- **One batch card for both** has no limit to hit, but every smoke case fails, because a smoke test isn't work that can wait: about 40% errors on the visible test, which are all its smoke cases.

The point is this: one provider account shared by interactive and bulk work is a resource the bulk work will take. Split them by who is waiting. The bulk work that can wait goes through the batch API, at half the price and with no per-minute limit, on capacity you size for its deadline; the interactive work keeps the real-time account to itself.

## What the simulator leaves out

A real batch API doesn't answer in seconds: you submit a file of requests and the results come back within a window the provider sets (often up to 24 hours), so a real suite submits its cases in large batches and collects the results, rather than holding a Worker slot per case. The simulator doesn't model that window as time; it only refuses batch calls for work someone is waiting on, which is why the scaled 30-second deadline works at all. Check that the provider's window fits your morning report. In the simulator each model card has its own per-minute bucket; a real provider counts the whole account together. Scoring a case (comparing the answer with the expected one, or asking a second model to grade it) is not simulated, and the scores themselves are not measured. A real loader would batch many scores into one warehouse insert.

## Things to try

- Point the Workers at the real-time card and run the full suite. Watch the smoke tests' errors start when the account's bucket runs out.
- Drop the Workers to 4 instances and run the slow night. Compare the busy slots with cases a second × seconds per case.
- Set the warehouse to 1 instance and run the full suite. Then find the smallest number of instances that keeps the p95 under 30 s.
