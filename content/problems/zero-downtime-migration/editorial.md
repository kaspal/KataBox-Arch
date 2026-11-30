# Editorial

## Where the load goes

The primary has 32 slots, and everything shares them. Live statements are short: about 5 ms each. At night, 1,000 requests a second keep about 5 slots busy; in the morning, 3,000 a second keep about 15 busy. A backfill chunk is the opposite: one 25 MB update holds a slot for about 2 s. So each executor that is writing a chunk takes one slot away from the live traffic for as long as it writes, and a task spends most of its time doing just that.

That turns the number of executors into the backfill's speed limit, and the only one that matters:
- **Too many**, and in the morning the live traffic's 15 slots plus the backfill's leave the primary no room. Live statements queue behind chunks that take 2 s each.
- **Too few**, and the 600 chunks don't finish in 6 hours. 600 tasks of about 2.25 s each are 1,350 executor-seconds: in 360 s, that is 3.75 executors with no margin at all, and real writes have a slow tail.

The right answer sits between: as slow as possible while still finishing well inside the deadline.

## The reference design

The live path is an AWS ALB and the Go App Servers at their 2 default instances, reading and writing the PostgreSQL primary, with its concurrency at the 32 the statement fixes. The backfill runs on an Apache Spark on Amazon EMR Batch card with **2 instances** of the default 4 executors: 8 chunks at a time, wired to the primary with a Query edge.

It costs about $775 per month: $350 for the Batch card, $260 for the primary, $140 for the App Servers and $25 for the load balancer.

"The backfill on a quiet night" runs the live traffic at 1,000 requests a second. The backfill finishes in about 200 to 210 s, well inside the 360 s deadline. The live p95 is about 28.8 ms, with no errors, and the primary is about 31% busy over the test.

"The morning rush arrives mid-backfill" triples the live traffic from 30 s in and keeps it there. The backfill's 8 slots and the live traffic's 15 or so still fit in 32 with room for bursts. The live p95 stays at about 28.8 ms, with no errors, and the backfill finishes in about 210 to 230 s, slowed a little by the busier primary. The primary is about 69% busy over the test.

Props changed from their defaults:
- **Batch instances 2** (default 4). This is the throttle. 8 executors hold about 8 of the primary's 32 slots. With 1 instance (4 executors) the backfill misses the 360 s deadline, already on the quiet night. With 3 instances (12 executors) it still passes, with a morning p95 of about 30.5 ms, but closer to the edge. With the default 4 instances it breaks the morning, as the next section shows.
- **SQL concurrency 32**, the instance size the statement fixes.

There is no cost challenge for this problem: the cheapest design the search found that passes every test costs $635, 82% of the reference, not under the 80% line.

## Why the first try breaks

The obvious first try runs the backfill on a Batch card left at its defaults: 4 instances of 4 executors, 16 chunks at a time, as fast as the cluster goes. It costs about $1,125 per month. On the quiet night it looks great: the backfill is done in about 100 to 120 s, a third of the window, and the live p95 is about 28.8 ms. The night has room for 16 chunks: 5 live slots plus 16 is 21 of 32.

Then the morning traffic arrives while the backfill is still writing. The live traffic needs about 15 slots, and the backfill holds about 16, each for 2 s at a time. The primary has no slack left. Live statements wait behind the chunks, the App Servers hold their slots while they wait, and their queues overflow. About 1.5% of all requests in the test fail, and the live p95 reaches about 434 ms. Shoppers see errors at checkout for as long as the backfill keeps writing.

The point is this: a backfill is a background job on a shared, live database, and its speed is a setting you choose, not "as fast as it goes". Give it the pace that meets the deadline with margin, and leave the rest of the primary to the traffic it exists for. Finishing early buys nothing; taking the primary's slots at the wrong moment breaks the product.

## What the simulator leaves out

A real backfill's load is mostly I/O, write-ahead log and replication traffic, plus row locks that can block live updates of the same orders. Here it is only the slots each chunk holds. Real throttles are often a pause between chunks, a smaller chunk size or a check of the replicas' lag, adjusted while the job runs; here the only throttle is the number of executors, fixed for the whole run. The rest of an online migration (adding the column, writing both old and new code paths, validating the data, then adding the constraint) happens outside this problem. The 6-hour window is scaled to 360 simulated seconds.

## Things to try

- Set the Batch card to 4 instances and run the visible test, then the hidden one. Compare the backfill's finish time with the live p95 in the morning.
- Set it to 1 instance and run the quiet night. How far past the deadline does the backfill land?
- Start from 3 instances and watch the primary's busy share once the morning rush begins.
