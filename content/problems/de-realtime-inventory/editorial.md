# Editorial

## Where the load goes

The reads are the big number and the easy part: about 5,000 stock checks a second, almost all answered by Redis in well under a millisecond. The hard part is how old Redis's copy is when a shopper reads it.

A count is stale from the moment its change commits until the read model has it. So the stale reads come from two numbers: how many changes are waiting at any moment, and how often shoppers read those items. Little's law gives the first: changes a second × how long each one waits.
- **Refreshed once a minute**, a change waits for the end of its minute plus a few seconds, about 35 s on average. On a normal day that is 50 × 35 ≈ 1,750 counts out of date at any moment; during the sale, 1,000 × 35 ≈ 35,000.
- **Applied change by change**, a change waits for one trip through the stream and the consumer, about 10 ms: on a normal day under one count out of date at a time, during the sale about 10.

Popular items are the ones shoppers check and the ones that sell, so the stale counts are exactly the ones being read. That is why a refresh that sounds frequent enough leaves so many reads wrong.

The second number is throughput. Each change holds a consumer slot, and a stream partition, for about 10 ms while the consumer reads the item's reservations and writes Redis. During the sale about 1,000 changes arrive a second: about 10 in flight. A pipeline that carries fewer falls behind, the changes queue in the Stream, and every one of them is late and its count stale while it waits.

## The reference design

An AWS ALB sends the traffic to 2 Go App Servers. They read Redis cache-aside, with PostgreSQL behind it, and commit stock changes to PostgreSQL. PostgreSQL publishes every committed change to an Apache Kafka Stream with 16 partitions. Apache Flink, 4 instances with the default 4 slots each (16 slots) and no window, takes each change as it comes, reads the item's reservations from PostgreSQL and writes the new count into Redis. Redis keeps its defaults (2 GB, TTL 300 s): a write from Flink refreshes the count, and a count nobody changes is re-read from PostgreSQL when it expires.

It costs about $882 a month: $280 for Flink, $260 for PostgreSQL, $153 for Kafka, $140 for the App Servers, $25 for the ALB and $24 for Redis.

"A normal day" has a p95 of about 20 ms, no errors, nothing lost, and 0.00% stale reads. "Weekend sale: twenty times the stock changes" has a p95 of about 26 ms and 0.05% stale reads, with Flink about 63% busy. The stock changes are about a tenth of the sale's traffic, so their completion, from the till until Redis has the change, is inside that p95: tens of milliseconds.

Both the partitions and the slots had to grow:
- With the defaults, 6 partitions and 2 Flink instances (8 slots), the sale's changes queue in the Stream: the p95 reaches about 18.0 s and 11.6% of the reads are stale. Spark Structured Streaming with no window gives the same numbers.
- 4 Flink instances on 6 partitions are no better (18.0 s, 11.6%): the partitions are the cap.
- 16 partitions on the default 2 Flink instances reach about 6.8 s and 7.4% stale: now the 8 slots are the cap, 100% busy.
- 12 partitions and 3 Flink instances pass (p95 about 27 ms), but Flink is about 83% busy; 16 and 4 leave room for a bigger sale.

This problem has no cost challenge: the cheapest design the search proved costs about $724, 82% of the reference, above the 80% a challenge needs.

## Why the first try breaks

A common first try keeps the same cards but treats the read model like a report: Spark Structured Streaming collects the changes in one-minute windows (Window Tumbling, 60 s) and writes them to Redis when each minute closes, the way a job that polls the database every minute would. It costs about $742.

On a normal day it passes: about 1,750 counts are out of date at any moment, and 3.89% of the reads are stale, under the 5% limit. The p95 is about 20 ms, because the reads dominate it.

The sale breaks it. Twenty times the changes leave about 35,000 counts out of date at once, most of them the popular items shoppers are checking: 25.1% of the reads are stale, five times the limit. Every minute the job also applies a minute's changes at once, and their reservation reads arrive at PostgreSQL in one burst that it can't queue; the ones it refuses are retried, so nothing is lost, but nothing about the read model gets fresher either.

No sizing fixes a refresh interval. The point is this: a read model is as fresh as the path that feeds it. Read committed changes from the database's log as they happen, apply each one on its own, and size the stream's partitions and the consumers' slots for the busiest hour, so a change waits milliseconds, not until the next minute.

## What the simulator leaves out

The simulator measures a stock change until the read model has it, but the first try's p95 stays at about 19 ms even in the sale: the changes that wait for their minute don't show up in that percentile here. The stale reads are what show its delay, which is why this problem limits them. Stale reads are counted when a read finds a copy older than the latest commit, whatever the change: a count that went from 57 to 56 is as stale as one that went from 1 to 0. Debezium is not a separate card; its snapshots, offsets and restarts aren't simulated, and neither is the order of changes across partitions (changes to one item keep their order). Reservations are a read from PostgreSQL here; a real availability service might keep them in the consumer's own state. Redis isn't replicated: a restart would empty it, and the reads would fall back to PostgreSQL until the counts are filled again; no test does that here. The till waits only for the commit; the race between two tills selling the last unit is another problem (inventory across warehouses, in Core Set 4).

## Things to try

- Set the reference's Flink to Window Tumbling, 60 s, and run the normal day, then the sale.
- Set Kafka back to 6 partitions and run the sale. Watch the Stream's backlog and the stale reads.
- Give Flink 2 instances again with 16 partitions and see which cap is reached now.
