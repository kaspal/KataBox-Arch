## 1

A count is stale from its commit until the read model gets the change. If the read model is refreshed once a minute, each change leaves its item stale for about half a minute on average. How many items is that at 50 changes a second, and at 1,000? Popular items, which most shoppers check, change most often.

## 2

Apply each change on its own, as it commits: the database's change log feeds a Stream, and a consumer writes each change into the Cache within milliseconds. Then size the pipeline for the sale: each change holds a consumer slot for about 10 ms, and the Stream hands out one change per partition at a time. How many changes are in flight at 1,000 a second?

## 3

Wire PostgreSQL with a Publish edge to Apache Kafka with 16 partitions. Apache Flink with 4 instances (16 slots) and Window None consumes it, reads PostgreSQL and writes Redis. In front: an AWS ALB and 2 Go App Servers, reading Redis cache-aside with PostgreSQL behind it.
