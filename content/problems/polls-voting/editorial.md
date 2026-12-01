# Editorial

## Where the load goes

At 500 rps, 400 requests a second are votes and 100 are reads of a poll's totals. 10% of the votes, 40 a second, come from just 300 fan-club accounts, so the same account's vote often arrives twice within a few milliseconds. When the host says "vote now", the traffic jumps to 15 times the peak, 7,500 rps, for 20 seconds: 6,000 votes a second, 600 of them from those 300 accounts, about two copies per account every second.

So there are two separate worries. Copies of one account's vote race each other through "read, then write", and a check-then-write that lets both through records a double vote. And for 20 seconds votes arrive far faster than a steady design records them.

## The reference design

An AWS ALB sends viewers to the Voting API, 2 Go instances. The API publishes each vote to a RabbitMQ queue and answers at once. 10 Celery Workers with a Service time of 5 ms take votes from the queue and record them in a DynamoDB table: a read ("has this viewer voted in this poll?"), then the write. The table has "Conditional writes (check and set in one step)" on and 16 partitions. The Voting API reads totals from the same table. This costs about $1,756 per month: $821 for DynamoDB, $700 for the Workers, $140 for the API, $70 for the queue and $25 for the ALB. On "An evening with the show on air" votes are recorded with a p95 of about 49 ms, no errors, and the Workers are about 12% busy.

The conditional write is the vote, written as "store this vote only if no vote exists for this viewer and poll" (a DynamoDB condition expression). When two copies of one account's vote race, both may read "not voted yet", but only the first write succeeds; the second is refused and the vote is simply not counted again.

"The host says \"vote now\"" runs for 90 seconds, multiplies the traffic by 15 from 20 seconds in for 20 seconds, allows a p95 of 30 seconds and no conflicts at all. The Voting API only publishes, so it stays about 11% busy and nothing is turned away. The votes wait in the queue, and the 80 Worker slots record them as fast as they can: the backlog is gone about 18 seconds after the spike ends. The p95 is about 15 s, with about 0.07% errors, no votes lost and 0 conflicts.

The Worker settings and the partitions go together. Recording a vote is small work, so 5 ms instead of the default 100 ms. 10 instances give 80 slots, which drain the burst well inside the 30 s limit. DynamoDB has 4 partitions by default, and a write takes three times the capacity of a read: with 4 partitions the table can't keep up with 80 Workers, about 6% of requests fail and about 2,173 votes are lost. With 16 it is about 20% busy over the test. In this teaching price model, DynamoDB on demand charges per request, not per partition, so the extra partitions cost nothing.

This problem has no cost challenge. The cheapest design the search found that passes both tests costs about $1,476, 84% of the reference: most of the bill is per vote, whatever you choose.

## Why the first try breaks

A common first try has the same edge and 2 Go App Servers, which read and write a single PostgreSQL directly: no queue and no conditional write. It costs about $425 per month and is Accepted on "An evening with the show on air", with a p95 of about 39 ms. But it already lets double votes through: 4 conflicts happen in that run; that test just doesn't judge them.

"Vote now" breaks it twice. The App Servers hold a slot while they wait for both database calls, and 15 times the traffic is more than their 128 slots can hold: they turn away about 19,451 requests, and about 10.5% of all requests fail. Meanwhile the copies from the fan-club accounts race through read-then-write: about 291 double votes. A bigger App Server tier would fix the errors, but not one of the double votes.

The point is this: "one each" is a property of the write, not of the server. Only a conditional write keyed by voter and poll makes the second copy fail. Turn off conditional writes in the reference and the queue still absorbs the burst, but about 285 double votes come back.

## What the simulator leaves out

A real vote store usually keeps the per-voter records apart from the running totals, and a worker adds the counted votes to the totals in batches. A single counter row that every vote updates would also make votes wait for each other's row locks; the simulator charges nothing for that wait, and doesn't model the totals separately at all.

The queue here never hands one vote to two Workers. In real life a Worker that crashes mid-vote gets its message delivered again, and the conditional write is what keeps that retry from counting twice.

## Things to try

- Turn off "Conditional writes (check and set in one step)" in the reference and run "vote now". Count the conflicts.
- Set the DynamoDB table back to 4 partitions and run "vote now" again. Watch where the errors come from.
- Remove the queue so the Voting API records votes itself, and run "vote now". How many App Server instances does it take to stop the errors?
