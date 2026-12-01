# Editorial

## Where the load goes

The work is small: 4 batches a second, each a warehouse read of about 300 ms and one CRM call of about 250 ms. A connector slot holds a batch for about 0.75 s in all, so one slot sends about 1.3 calls a second, and 4 batches a second keep about 3 slots busy.

The limit is not yours. The CRM takes 10 calls a second from your account and refuses the rest with a 429. On a normal day that never matters: you only send 4. It matters when the Scheduler publishes faster than the CRM accepts. During a rescore it publishes 16 batches a second for 30 s, 480 batches in all, and the question is who absorbs the difference.

A connector that keeps up with the Scheduler passes the difference straight to the CRM. A connector with a fixed number of slots can't send faster than its slots allow, so the difference waits in the Queue, and a Queue is built for that.

## The reference design

An Airflow Scheduler publishes the batches to an Amazon SQS Queue. A Kafka Connect Data Connector with 1 instance and a Concurrency per instance of 6 consumes it, reads each batch from a Snowflake Data Warehouse and calls the CRM. The Queue is wired with Publish to a Dead-Letter Queue. It costs about $1,539 per month: $1,436 for Snowflake (the sync reads it every second, so it never suspends), $70 for the connector, $20 for the Scheduler and $13 for SQS.

**Concurrency 6 (the default is 4) is the throttle.** Six slots at about 0.75 s each send at most about 8 calls a second, under the CRM's 10 even when the Queue is full. On a normal day the connector is about 50% busy and a batch reaches the CRM in about 1.5 s at p95. During the rescore the connector is about 82% busy over the test, the Queue holds what it can't send yet, and the backlog drains once the rescore ends: the p95 is about 29 s against the 60 s limit, with nothing lost and nothing dead-lettered.

The slot count has a window. With the default 4 slots (about 5 calls a second), the throttle is too tight: the rescore's backlog takes too long to clear and the p95 reaches about 60.1 s, an SLO breach. With 7 slots (about 9.3 calls a second) the connector sometimes goes over the limit: with "Maximum retries" at 0, 3 of 20 seeds had batches refused. Six is the most that stays clear of it.

For the cost challenge, a proof design comes in at 22% of the reference's cost, under the 50% target. It keeps the same 6-slot connector, Queue and Dead-Letter Queue, and reads the batches from a ClickHouse Data Warehouse (about $250 a month here) instead of Snowflake. The throttle doesn't depend on the warehouse; the bill does.

The Dead-Letter Queue costs nothing while it is empty. It is there for a batch that fails for another reason (a record the CRM rejects, an outage longer than the retries), so a failure is kept for a replay instead of lost. The tests count dead-lettered batches as failures, so it can't hide a sync that doesn't work.

## Why the first try breaks

The first try sizes the connector for the rescore: 16 slots, enough to send all 16 batches a second as they arrive, with the Queue's default 3 retries and no Dead-Letter Queue. It costs the same $1,539 and passes "A normal day" (p95 about 1.4 s): 4 calls a second are far from any limit.

"A new churn model rescores every customer: 4 times the batches for 30 s" breaks it. The connector keeps up with the Scheduler, so the CRM receives about 16 calls a second and refuses about 6 of them. Each refused batch goes back to the Queue, waits 1, 2 and 4 s, and is sent again into the same crowd. About 37 batches (3,700 customers) run out of retries and are lost. The test fails as dropped requests on every seed. With a Dead-Letter Queue wired, the same batches end up there instead, and the test still fails.

Raising "Maximum retries" to 10 on the same 16 slots also passes here (p95 about 24 s): each batch keeps knocking until a call gets through. It costs more than it looks. Every retry reads the batch from the warehouse again, which is about 45% busy during the rescore instead of about 28%, and a real CRM counts 429s against your daily quota or blocks a client that keeps ignoring them. Pacing the sync below the limit gets the same batches through with no refused calls at all.

## What the simulator leaves out

Real CRMs often limit calls per 10 seconds and per day as well as per second, and answer a 429 with a Retry-After header; here the limit is a single bucket of 10 calls a second. Real reverse-ETL tools also diff the warehouse table themselves; the query that finds the changed customers is not simulated, and the batches simply appear on the Queue. The connector's "API rate limit" field is not simulated, so the slot count is the throttle. Whether the CRM merges the records correctly is not judged.

## Things to try

- Set the reference's connector to a Concurrency per instance of 16 and run the hidden test: the same Queue, now with lost batches.
- Try the default Concurrency per instance of 4 and watch the rescore's p95 reach the limit.
- Wire the first try to a Dead-Letter Queue and count what lands in it during the rescore.
