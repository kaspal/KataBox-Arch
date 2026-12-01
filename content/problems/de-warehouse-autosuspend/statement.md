# Warehouse Auto-Suspend for Cost

## The product

A chain of 400 hardware stores gives its store managers a sales dashboard: yesterday's sales, stock that runs low, the week against last year. The dashboard has a dozen tiles, and each tile is one query on a Data Warehouse.

Nobody looks at the dashboard all day. The managers open it in waves: when a regional call starts, about 15 managers open it within half a minute, and every tile runs its query. Between the waves, nobody queries the warehouse at all. At month-end, finance and the area managers join in, and each wave brings 3.5 times the queries.

You are choosing the warehouse and its size. The dashboard must stay fast in every wave, month-end included, and the bill must fit the budget.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 6 queries/s during a wave (21 at month-end) |
| p95 latency | 2 s or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $780 per month |

## The traffic

- **A dashboard tile runs its query** (100%). The query reaches the dashboard's server (an App Server), which runs it on a Data Warehouse. Each query scans 0.2 GB. Managers often open the same view, so half the queries repeat a recent one, and a warehouse's Result cache answers those without scanning.

Each test is half an hour of a working morning: a wave of 30 s at the start and another 15 minutes later, with no queries in between. The monthly cost counts the month as if every half hour looked like the test.

## The warehouse

On the Data Warehouse card:

- **Instances** are the warehouse's clusters (or nodes). Each runs **Concurrency per instance** = 8 queries at once; more queries wait in the warehouse's queue, and when the queue is full, the warehouse refuses them.
- A query takes the **Query overhead** (300 ms) plus its scan at the **Scan rate per query** (1 GB/s). The instances share their scan rate among the queries running at once: a warehouse scans at most instances × 1 GB/s in total, and a single query never faster than 1 GB/s. Keep concurrency, scan rate and overhead at their defaults; to scan more GB a second, add instances.
- **Snowflake** costs $1,460 a month per instance if it runs all the time, but it is billed only while it works: after **Auto-suspend after** (60 s by default) with no query, it suspends and stops billing until the next query wakes it. Snowflake bills at least a minute each time it resumes, so an Auto-suspend under 60 s saves nothing in practice; the simulator doesn't model that minimum, so keep it at 60 s or more.
- **Amazon Redshift** (provisioned) costs $396 a month per node and **ClickHouse** (self-managed) $250 a month per node. Both run, and bill, all the time.

A Go App Server costs $70 a month. Prices are the registry's teaching prices.

## The tests

One test is visible. You can run it as often as you like:

- **A regular morning: two waves of dashboard loads**: the traffic above.

One more test is hidden, and you see only its name: **Month-end close: 3.5 times the queries in every wave**. Your design has to pass both.
