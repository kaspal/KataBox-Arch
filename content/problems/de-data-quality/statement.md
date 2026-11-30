# Data Quality Checks and Alerts

## The product

You run the data platform of an online store. Every night a load job adds yesterday's orders to a lake table (Apache Iceberg) that holds a year of orders, about 12 GB a day. At 6:00 the finance and sales reports are built from that table, and a bad load (missing rows, null prices, a currency column full of zeros) would put wrong numbers in front of the whole company.

So between the load and the reports, a Batch Compute job (Apache Spark on Amazon EMR) checks yesterday's data: row counts against the day before, nulls, duplicate order ids, values out of range. A Scheduler (Airflow) starts it as soon as the load has landed. Each check posts its result to the alerting service, which pages the on-call engineer and holds the reports when a check fails. The load usually lands at 5:45, so the checks have 15 minutes. Some nights it lands late, and the checks still have to be done by 6:00.

## What you must meet

| Goal | Target |
| --- | --- |
| Job | 200 tasks of 2 executor-seconds each, starting at 0 s |
| Deadline | the whole job finishes within 900 s of its start (300 s when the load is late) |
| Errors | 0.1% or less |
| Budget | $1,100 per month |

The monthly cost is what the cards would cost if they ran all month, the same rule as every other problem (a Batch Compute node costs $175 a month; a Lakehouse Table bills the data it stores). Prices are the registry's teaching prices.

## The traffic

There is no user traffic to serve: the nightly check job is the whole workload.

- **Check yesterday's orders** (a job). It starts at 0 s and splits into 200 tasks, one per slice of yesterday's data. Each task waits for a free executor and holds it for 2 executor-seconds of checks (each run varies a little), plus the Batch card's overhead to start the task (200 ms by default). It reads its share of the table from the Lakehouse Table, then posts its results to the alerting service (about 80 ms at the median, 400 ms at p99). The job finishes when its last task does.

How the cards behave here:

- The table holds 365 days of orders: 4,380 GB. The checks only need yesterday, but a task reads what the table makes it read. With **Partitioning** `none` (the default) every query reads the whole table; with `day` it reads only the days its filter asks for; with `hour`, only the hours. The job's reading is split evenly over its 200 tasks.
- A task reads the table at about 0.5 GB a second, and opening each file (128 MB, the table's **Target file size**) costs a little more.
- A Batch Compute node has 4 executors (keep "Executors per node" at 4; more are billed as a bigger machine). Parallel tasks = nodes × executors per node.
- Set the table's **Stored data (TB)** to what it holds: 4.4 TB.

## The tests

One test is visible. You can run it as often as you like:

- **An ordinary night: the checks have 15 minutes**: the job must finish within 900 s.

One more test is hidden, and you see only its name: **The load lands late: the checks have 5 minutes**. Your design has to pass both.
