# Editorial

## Where the slots go

1,000 checks are due every second. Each one holds a Worker slot for the 5 ms of preparation, the call to the site and the write of the result. The sites answer in about 150 ms at the median, but the slow tail pulls the average up to a little over 200 ms, so on a normal minute about 230 slots are busy at any moment.

The shared host carries 5% of the checks: 50 a second. When it refuses connections, each of those calls fails after about a second, which adds about 50 busy slots. That is harmless. When it stops answering, each call waits 20 seconds longer. If the Workers wait it out, the shared host alone needs about 1,000 slots, four times the whole normal load, and checks of every other site queue behind them.

So the number that matters is not how many checks fail but how long a failing check is allowed to hold its slot.

## The reference design

A cron Scheduler, the check clock, publishes each due check to a RabbitMQ Queue. Both are left at their defaults. One Celery Worker card, Checkers, consumes it:
- 8 instances at a concurrency of 64, raised from 8 because a check spends almost all its time waiting on the site: 512 slots;
- a service time of 5 ms, down from the default 100 ms, because preparing a request is quick;
- a call timeout of 2,000 ms, the statement's rule: after 2 seconds the site counts as down, so the Worker stops waiting, frees the slot and records "down".

Results go to an InfluxDB Time-Series Database at its defaults. The design costs about $834 per month: $560 for the Checkers, $184 for InfluxDB, $70 for RabbitMQ and $20 for the cron.

On "A normal minute" the p95 check time is about 658 ms, almost all of it the sites' own slow tail, and the Checkers are about 45% busy. 2,000 ms is far above the sites' p99 of 1,200 ms, so the timeout cuts almost no healthy check.

"The shared host refuses connections" gives a p95 of about 868 ms: the refused calls fail fast and are recorded as down. "The shared host stops answering" adds 20 seconds to every call to the shared host from 20 s in, for 30 seconds. Each of those calls now ends at the 2-second timeout. The p95 is again about 868 ms, the Checkers are about 54% busy, and nothing is lost.

For the cost challenge, a proof design comes in at $604, 72% of the reference: the same timeout with 5 Checker instances and a Temporal schedule instead of the cron. The reference keeps 8 instances to leave headroom for a busier minute than the stated peak.

## Why the first try breaks

A common first try is the same clock, queue and database, with Checkers sized for the normal minute and no call timeout: 6 instances at a concurrency of 64, 384 slots. It costs about $694, and on "A normal minute" it is about 60% busy, with the same p95 of about 658 ms. It also passes "The shared host refuses connections", so the visible tests look fine.

"The shared host stops answering" breaks it. Every check of the shared host now holds its slot for over 20 seconds, the 384 slots fill, and the checks of every other customer wait in the queue behind them. The Checkers are about 86% busy over the run, and the p95 check time is about 23,695 ms, almost five times the limit. Nothing is lost: the queue kept every check. They are late, and late checks mean late alerts for sites that were never down.

Buying more Workers instead is not the answer. Without a timeout, the design passes the hang only with about 17 instances, and that costs about $1,464, over the budget. The same 6 instances with a call timeout of 2,000 ms pass every test, with a p95 of about 868 ms during the hang and the Checkers about 72% busy.

The point: a dead server that refuses you costs a second; a dead server that never answers costs whatever you are willing to wait. Decide how long an answer is worth, and stop waiting there.

## What the simulator leaves out

The simulator treats all the customers' sites as two providers, so "the shared host stops answering" hangs every site on it at once. Real checkers also retry a failed check from a second location before they alert, so one network blip doesn't wake a customer up, and they spread checks over the minute by site instead of in one clock tick. A check that times out is shown here as a completed check (the result "down" is stored), which is what an uptime service does. Calls to the sites have no price.

## Things to try

- Remove the call timeout from the reference and run "The shared host stops answering". Watch the queue and the p95.
- Set the call timeout to 10,000 ms and run the hidden test again. The checks of the shared host now end at 10 seconds, the Checkers are about 79% busy, and the p95 is about 8,133 ms: a timeout only protects you if it is short.
- Remove the timeout and raise the instances until the hidden test passes. Compare the cost with the budget.
