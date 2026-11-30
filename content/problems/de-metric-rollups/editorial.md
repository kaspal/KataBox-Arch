# Editorial

## Where the load goes

Writes are easy here. About 1,000 batches arrive a second, and Grafana Mimir writes one in about a quarter of a millisecond: one instance has room for far more.

The reads are what matter, and a read from the time-series database costs 2 ms for every hour it covers:
- a 6-hour panel: 1 ms + 6 × 2 ms ≈ 13 ms;
- a 30-day panel: 1 ms + 720 × 2 ms ≈ 1.44 s, with a slow tail.

A read holds one of the instance's 64 slots for its whole time. On a normal day about 11 month panels arrive a second: 11 × 1.44 ≈ 16 slots busy, a quarter of the instance. The capacity review multiplies the month panels by 6: about 66 a second, 66 × 1.44 ≈ 95 slots, more than the 64 there are. The agents' writes need the same slots, so they queue behind the panels too.

A 30-day chart doesn't need the raw points. It draws one value per minute, 43,200 values per series, while the raw data holds six times as many points and the database walks every hour of them. Adding the points up once, as they arrive, turns each panel read into a read of rows that are already summed.

## The reference design

An NGINX load balancer sends every request to the Go App Servers (2 instances). The App Servers publish each batch to an Apache Kafka Stream with 16 partitions. Apache Flink, 4 instances with the default 4 slots each (16 slots), consumes it and, for each batch, writes the raw points to Grafana Mimir and adds them to the minute's rollup row in PostgreSQL. The App Servers read every panel, 6-hour and 30-day, from the PostgreSQL rollups; only Flink writes to Mimir.

It costs about $1,042 a month: $280 for Flink, $260 for PostgreSQL, $184 for Mimir, $153 for Kafka, $140 for the App Servers and $25 for the load balancer.

"A normal day" has a p95 of about 31 ms with no errors and nothing lost. Flink is about 64% busy, PostgreSQL about 7%. "Capacity review: everyone opens the 30-day dashboards" gives the same numbers: a 30-day panel is now a few milliseconds of PostgreSQL, like a 6-hour one, so six times as many of them hardly show.

Why 16 partitions and 16 Flink slots? Each batch holds its slot for about 10 ms (the two writes and the hops between them), so about 1,000 a second need about 10 batches in flight. The Stream hands out one batch per partition at a time, so the partitions cap that number as well as the slots. With the defaults (6 partitions, 2 Flink instances) the pipeline falls behind on a normal day and the batches wait in the Stream: the p95 reaches about 35.9 s. 4 Flink instances with 6 partitions are no better (35.9 s), and 16 partitions with 2 instances still reach about 16.3 s. Both have to grow.

Panels at 6 hours also read the rollups. They could read raw points cheaply (13 ms), but a call goes to every store the App Server is wired to for that step, so wiring the App Server to Mimir as well would send half of the 30-day panels back to the raw points. Raw points stay in Mimir for alert rules and for zooming into a minute, which this problem doesn't simulate.

For the cost challenge, a proof design costs about $832, 80% of the reference: one App Server, 3 Flink instances (12 slots, enough for the 10 in flight) and Aurora PostgreSQL ($190) instead of PostgreSQL.

## Why the first try breaks

A common first try sends everything to the time-series database: the App Servers write each batch to Mimir and read every panel from it. It costs about $349 and passes "A normal day": the p95 is about 26 ms, with 0.026% errors, and Mimir is about 33% busy. The month panels are only 1% of the traffic, so their 1.4 s sit above the p95.

The capacity review breaks it. About 95 slots' worth of month panels meet 64 slots, the queue fills, and the database refuses what doesn't fit. The App Servers, each waiting on a slow read, fill up as well (99% busy). About 40.6% of the requests fail, agents' pushes among them, with a p95 of about 2.5 s. One team's dashboards have taken the monitoring of every server down with them.

More Mimir instances would hold the panels for a while, but every new instance pays to walk a month of raw points again for each panel, and the next review brings more panels. The point is this: precompute what long-range reads need. Keep raw points for recent detail, write per-minute rollups as the data arrives, and read the rollups for anything longer than a few hours.

## What the simulator leaves out

Flink's windows aren't used here. A real rollup job groups points into one-minute windows and writes one row per series per minute when the window closes; in the simulator a windowed job sends every record to its sinks at the close, all at once, which would turn each minute into a burst of tens of thousands of writes. Here the job adds each batch to its minute's row as it arrives instead (an incremental aggregate). It writes as many rows as batches, which overstates the rollup writes, and PostgreSQL still has room for them. The rollup read is one row per minute, and its size doesn't change the store's time here. Retention isn't simulated: real systems keep raw points for days or weeks and rollups for months or years, which is the other half of why rollups exist. Grafana Mimir and other TSDBs can downsample on their own (compactor or recording rules); the simulator has no such setting, so the rollups live in a separate store.

## Things to try

- Rewire the reference's App Server to read from Mimir as well as PostgreSQL, and run the review. Watch the panels split between the two stores.
- Set Kafka back to 6 partitions and run "A normal day". Compare the p95 with the 500 ms target, and watch the Stream's backlog.
- In the first try, give Mimir 2 instances and run the review again.
