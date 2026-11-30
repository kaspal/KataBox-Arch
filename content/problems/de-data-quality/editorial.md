# Editorial

## Where the time goes

The checks themselves are small: 200 tasks of 2 executor-seconds, 400 executor-seconds in all. On 16 executors (4 nodes of 4) that is about 25 s of work, plus the 200 ms overhead of starting each task.

The reading is what can be large. The checks filter on yesterday, but a table only skips what its layout lets it skip. With Partitioning `none` every query reads the whole table: the job reads all 4,380 GB, split over 200 tasks, so each task reads about 22 GB. At 0.5 GB a second that is about 44 s per task, for 2 s of checks: the executors spend 95% of the night reading data nobody looks at. With Partitioning `day` the table keeps each day's files apart, and a query for one day opens only that day: 12 GB for the job, 0.06 GB per task, about 0.12 s.

The cost of a full scan also grows every day the table grows. A check that reads one day costs the same in a year; a check that reads the whole table gets slower every night.

## The reference design

An Airflow Scheduler starts an Apache Spark on Amazon EMR Batch Compute card with its default 4 nodes of 4 executors (16 tasks at once). The Batch card reads an Apache Iceberg Lakehouse Table with Partitioning `day` and Stored data 4.4 TB (what it holds; the default of 10 TB would bill data it doesn't have), and each task posts its results to the alerting service. This costs about $824 per month: $20 for Airflow, $700 for the 4 Spark nodes and $104 for the table's 4.4 TB.

On an ordinary night the job finishes about 33 s after it starts, against a deadline of 900 s. When the load lands late, the same 33 s fits easily in the 300 s left. The reading is no longer the job's work: the checks are.

For the cost challenge, the search found a design at about 34% of the reference's cost ($279): a single Spark node, with the same day-partitioned table. Its 4 executors take about 126 s, still inside the late night's 300 s. The target is 50% of the reference's cost.

## Why the first try breaks

A common first try has the same cards and the same 4 nodes, and leaves the table at its default Partitioning `none`. It costs the same $824 and passes "An ordinary night": the job finishes in about 606 s, inside the 900 s window, so nothing looks wrong.

Every one of those 606 s is spent reading. Each task holds its executor for about 44 s of scanning and 2 s of checks, and 16 executors work through 200 tasks in about 13 rounds. When the load lands late and the checks have 300 s, the job is only half done: it is still running when the test ends (verdict "SLO breach"), and the reports would go out unchecked or late.

More nodes do not fix it within the budget. With full scans the job needs about 10 nodes to fit in 300 s, and 10 nodes cost $1,874 a month, against a budget of $1,100. Partitioning by day costs nothing and makes the job about 18 times faster.

The point is this: a quality check reads the slice it checks, so the table must be laid out by the column the check filters on. Partition by the load's date, and a nightly check costs the same on the first day and on the last.

## What the simulator leaves out

The simulator does not run the checks: it doesn't know whether a check passes, so every task posts a result and nothing is ever held. Pruning is modelled as a share of the table: `day` reads the days the filter needs (at least one), `hour` the hours; real engines also skip files by their column statistics, which helps a full table less than partitions do. The reading rate is a flat 0.5 GB a second per task; real reads depend on the file format, the columns read and the network. Scanning costs nothing per byte here (a lake table bills only what it stores); on a service billed per byte scanned, the full scan would also show up on the bill every night. The load job and the 6:00 reports are not simulated: the late load is modelled as a shorter deadline.

## Things to try

- Set the reference's Partitioning to `hour`. The checks ask for whole days, so they read the same 12 GB and the job takes the same time.
- Build the challenge design (one Spark node with the day-partitioned table) and compare its 126 s with the reference's 33 s.
- Give the first try 10 nodes. It makes the late night, at $1,874 a month.
