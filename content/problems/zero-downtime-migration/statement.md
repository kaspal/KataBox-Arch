# Zero-Downtime Schema Migration

## The product

You run the orders service of an online shop. Its 120 million orders live in one PostgreSQL primary. The team is changing the schema: every order gets a new column, the delivery region, which a new feature will filter on. The shop can't go down for it.

Most of the migration is already done safely. The column was added as nullable, which is instant. The app already writes it for every new order. What remains is the backfill: computing the region for every existing order and writing it, chunk by chunk, on the same primary that serves the live traffic. The data team wants the column complete before the feature launches, which leaves one night: 6 hours.

You start the backfill late at night, when traffic is low. The morning traffic arrives while it is still running.

## What you must meet

| Goal | Target |
| --- | --- |
| Live traffic | 1,000 requests/s at night, up to 3,000 by day |
| p95 latency (live requests) | 100 ms or less |
| Errors | 0.1% or less |
| Availability | 99.9% or more |
| Backfill deadline | 360 s of simulated time (6 hours) |
| Budget | $1,150 per month |

Time is scaled in this problem: one simulated second stands for one real minute.

## The traffic

- **Load an order** (70% of the live traffic). An App Server reads the order from a data store.
- **Place or update an order** (30%). An App Server writes the order to the database's primary.
- **Backfill the new column**: one job, started at 0 s. It has 600 tasks, one per chunk of 200,000 orders. A Batch card runs the tasks, one per executor at a time. Each task takes about 0.05 s of work plus the card's 200 ms task overhead, then makes one write to the SQL primary through a Query edge from the Batch card. A chunk's update writes about 25 MB, and SQL time grows with the size of the write, so each one holds a database slot for about 2 s. The job is done when its last task's write is done.

Your database team runs one instance size. Keep the **concurrency** of every SQL card at **32** (twice its 16 vCPUs): it can run 32 statements at once, and the rest wait in its queue. Everything on the primary shares those 32 slots: live reads, live writes and the backfill's chunks.

There are no outside services in this problem.

## The tests

One test is visible. You can run it as often as you like:

- **The backfill on a quiet night**: the live traffic at its night rate for 420 s, with the backfill starting at 0 s.

One more test is hidden, and you see only its name: **The morning rush arrives mid-backfill**. Both tests judge the live requests' p95 and errors and the backfill's deadline. Your design has to pass both.
