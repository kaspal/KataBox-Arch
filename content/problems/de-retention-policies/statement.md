# Retention and Deletion Policies

## The product

Your product's events land in a lake: 200 Apache Iceberg tables on object storage, one per event type (page views, sign-ups, payments and so on). Each table grows by about 0.4 GB a day. The company's data policy keeps raw events for 90 days and then deletes them, so each table holds about 36 GB, 7.2 TB in all. A Snowflake warehouse reads the tables where they lie. All day, analysts and the product's internal dashboards open 90-day trend charts.

Every night a retention run deletes, in every table, the day that has just turned 91 days old. Airflow queues one delete task per table, and workers send each delete to the warehouse. The charts keep running while it happens: the dashboards refresh, and analysts in other time zones are at work.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1 chart/s, plus 1 delete/s during the retention run |
| p95 latency | 5 s or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $7,000 per month |

The budget is checked against the cost of "A working day", as if its peak lasted all month.

## The traffic

- **Open a 90-day trend chart**. The analysts' Client calls your App Server, which sends the query to a Data Warehouse. The warehouse reads the Lakehouse Table it is wired to with a Query edge. A chart reads a few columns of one table across all 90 days: 1.5 GB, however the table is laid out.
- **Delete one table's oldest day** (only during the retention run, one a second). A Scheduler publishes the task to a Queue, and a Worker takes it and sends the delete to the same Data Warehouse. The delete removes one day out of the table's 90: 0.4 GB of whole rows. Its latency is measured to completion: from the moment the task is queued until the delete is done.

A query's time in the warehouse is its Query overhead (300 ms) + the data it scans ÷ its Scan rate per query (1 GB/s) + 20 ms for each file it opens, 8 files at a time. The warehouse's instances share their scan rate: three instances scan 3 GB a second between them, whatever is running, and a single query never scans faster than one instance's 1 GB/s. While it runs, a query holds one of the warehouse's slots (Instances × Concurrency per instance). The chart page waits 5 s (the Client's default Timeout); after that the chart fails.

A delete in a lake table rewrites the files that hold the rows it removes. Which files those are depends on how the table is laid out.

## The tests

One test is visible. You can run it as often as you like:

- **A working day**: the charts above, at peak, for 90 seconds. The retention run doesn't run during the day.

One more test is hidden, and you see only its name: **The nightly retention run**. It simulates 90 seconds of the run. Your design has to pass both.
