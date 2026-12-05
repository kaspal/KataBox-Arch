# Editorial

## Where the load goes

By day the warehouse does one thing: trend charts. Each chart reads 1.5 GB, however the table is laid out, so it takes 0.3 s of overhead + 1.5 s of scanning + 12 files of 128 MB × 20 ms ÷ 8 ≈ 1.83 s. One chart a second brings 1.5 GB a second to a warehouse whose three instances scan 3 GB a second between them: half its scan rate.

The retention run adds one delete a second. A delete needs one day of its table, 0.4 GB. How much it reads depends on the table's layout:
- **Partitioned by day**, each day's rows sit in files of their own. The delete reads that day's files and nothing else: 0.3 s + 0.4 s + about 3 files ≈ 0.71 s, and 0.4 GB. The run then brings 1.5 + 0.4 = 1.9 GB a second, under the 3 GB the instances scan.
- **Not partitioned**, rows from all 90 days are mixed in every file. Any file may hold a row that has to go, so the delete reads, and rewrites, the whole table: 36 GB. One delete a second brings 36 GB a second, twelve times what the instances scan.

The instances share their scan rate, so every GB a delete reads is a GB the charts queue behind. That is why the deletes break the charts, not only themselves.

## The reference design

The analysts' Client calls a Go App Server, which queries a Snowflake Data Warehouse with 3 instances. Snowflake reads the Apache Iceberg tables over a Query edge, with Partitioning By day, Compaction Daily (the default, 128 MB files) and Stored data 7.2 TB. For the retention run, Airflow publishes the delete tasks to an Amazon SQS Queue, and 2 Celery Workers (the default, 16 slots) take them and send each delete to the same Snowflake.

It costs about $4,850 a month: $4,380 for Snowflake ($1,460 per instance), $170 for the stored tables (7.2 TB at $0.023 per GB-month), $140 for the App Servers, $140 for the Workers and $20 for Airflow. SQS costs nothing on a working day: no tasks are queued.

"A working day" has a p95 of about 1.84 s and no errors. "The nightly retention run" has a p95 of about 2.03 s and no errors: the deletes take under a second each, the Workers are about 6% busy, and the charts hardly notice.

Three instances are needed for the charts alone. With 2, the working day already fails: 1.5 GB a second against 2 GB a second leaves bursts of charts waiting past the 5 s timeout, with 5.3% errors and a p95 of about 3.9 s.

Partitioning By hour gives the same results here: a delete for one day reads one day either way.

For the cost challenge, a proof design costs about $1,060, 22% of the reference. It keeps the day partitions and the shape, swaps Snowflake for 3 ClickHouse instances ($250 each instead of $1,460), and runs one App Server, one Worker and a Temporal scheduler. ClickHouse scans at the same 1 GB/s per instance here, so the same sizing holds at a lower price. The partitions are what make it pass: the challenge is about cost, the lesson is about the layout.

## Why the first try breaks

A common first try is the same design with the table left at Partitioning None. It costs the same $4,850 and passes "A working day" exactly like the reference (p95 about 1.84 s): the charts read all 90 days either way, so nothing on a normal day says the layout is wrong.

The retention run says it. Each delete reads the whole 36 GB table, and one arrives every second: the warehouse falls further behind by about 34.5 GB every second (36 + 1.5 − 3). Within seconds, every chart has minutes of scanning ahead of it, and the Client gives up after 5 s. About 90.4% of the requests fail, with a p95 of about 109 s. The Workers are 91% busy, holding their slots while deletes crawl through a backlog that only grows.

More instances don't fix it. With 12 instances (about $17,990 a month, over twice the budget), 72.9% of the requests still fail during the run: the deletes alone would need about 36 instances to keep up, before any chart runs.

The point is this: a retention policy is a delete you run every night, so lay the table out for it. Partition by the column the policy ages out on, here the event's day, and expiring old data becomes dropping old partitions. Without partitions, deleting one old day means rewriting every day.

## What the simulator leaves out

In real Iceberg or Delta, a delete whose filter matches whole partitions is a metadata change: the table stops listing those files, and nothing is read. Here the delete still reads its day once, which is conservative. The files themselves stay in object storage until a snapshot expiry job removes them; that job, and the storage it frees, aren't simulated, so Stored data stays at 7.2 TB. Real tables differ in size, and the run's 200 deletes come in whatever order Airflow sends them; here every table is the same size, and a test simulates 90 seconds of the run at one delete a second. Snowflake bills the seconds it is busy, extended by its auto-suspend time; the charts keep it busy all day, so each instance bills the full month. The ClickHouse price is a teaching price, and the simulator treats its scans like Snowflake's.

## Things to try

- Set Partitioning back to None and run "A working day": it passes. Nothing warns you until the night.
- Give the unpartitioned design 12 Snowflake instances and run the retention run again. Compare its cost with the reference's.
- Set Snowflake to 2 instances in the reference and run "A working day".
