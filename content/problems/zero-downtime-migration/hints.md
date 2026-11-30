## 1

Count the primary's 32 slots. How many does the live traffic need at night, and how many in the morning? How many does the backfill hold if every executor is writing a chunk at once?

## 2

The backfill's speed is its number of executors: each one keeps about one database slot busy. Too many, and the backfill takes the slots the morning traffic needs. Too few, and it misses its 6 hours. Work out the slowest pace that still finishes in time with room to spare, and give it exactly that many executors.

## 3

Run the backfill on an Apache Spark on Amazon EMR Batch card with 2 instances of the default 4 executors (8 at once), wired to the PostgreSQL primary with a Query edge. The live path is an AWS ALB and 2 Go App Servers on the same primary, with its concurrency kept at 32.
