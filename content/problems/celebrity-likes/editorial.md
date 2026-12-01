# Editorial

## Where the load goes

On an ordinary evening the load is 2,000 likes and 6,000 count reads a second, spread over a million posts. The most popular post gets about 7% of it. Any reasonable store copes.

The celebrity changes the shape, not just the size. The hidden test multiplies the traffic by 4 for 30 seconds, from 20 seconds in, and makes popularity far steeper (Zipf 1.6). Now one post gets about 44% of everything: about 3,500 likes and 10,500 count reads a second, all on one key.

A partitioned database (Cassandra, DynamoDB) spreads keys over partitions, but a key lives on exactly one. Its throughput is one partition's throughput, however many partitions the table has. That is the trap: the total load fits, and one key doesn't.

## The reference design

An AWS ALB sends the traffic to 5 Go App Servers. Each like is published to a Kafka stream with 32 partitions. 4 Celery workers, the aggregators, with 1 ms of work per like, consume it and write the post's counter into a Redis Cache used as a store. The App Servers read the counts from the same Redis. A Redis card serves all its keys from one place, so the hot post can use the whole card, and the counter that the likes update is the one the readers see.

It costs about $832 per month: $350 for the App Servers, $280 for the aggregators, $153 for Kafka, $25 for the ALB and $24 for Redis. An ordinary evening has a p95 of about 18.6 ms, with the App Servers about 17% busy, the aggregators about 22% and Redis about 9%.

"A celebrity posts a photo" passes with no errors and a p95 of about 19.0 ms. The App Servers reach about 43% busy, the aggregators about 56% and Redis about 22%. The skew changes nothing for Redis, because no key has a smaller share of the card than any other.

These props differ from their defaults:
- **Kafka partitions 32** (default 6). A stream hands out one message per partition at a time. With 6, an ordinary evening already builds a backlog (a p95 of about 6.0 s), and the celebrity test fails with about 7.8% errors.
- **Aggregators: 4 instances, 1 ms of work** (defaults 2 and 100 ms). Adding one to a counter is a tiny job; 4 instances at Celery's default concurrency of 8 give 32 slots, one per partition.
- **App Server instances 5** (default 2). The spike's 32,000 requests a second leave them under half busy.
- **Redis TTL 86,400 s** (default 300 s). A counter is the only copy of the count, so it must not expire.

There is no cost challenge here: no design that passed both tests came in under 80% of the reference's cost.

## Why the first try breaks

The obvious first try keeps the same App Servers, stream and aggregators, and stores the counters in Cassandra with 2 partitions: each like is an increment of the post's row, and the counts are read from the same table. It costs about $1,308 per month and passes an ordinary evening with a p95 of about 23.6 ms, with Cassandra about 45% busy.

The celebrity test fails with about 28.4% errors and a p95 of about 23.2 s. Cassandra is about 75% busy on average, which hides the real picture: the partition that holds the hot post is full and dropping requests, while the other has room. The aggregators wait on the full partition, the stream backs up, and the count reads for the hot post fail with it.

More partitions don't help. With 8 partitions the counters cost about $2,808, over the budget, and the celebrity test still fails with about 8.2% errors, while Cassandra is only about 24% busy on average. The hot key still lives on one partition.

The point is this: when one key takes a large share of the traffic, capacity per key matters more than total capacity. Count it somewhere a single key can use the whole machine, behind a log that keeps every like, and read it from the same place.

## What the simulator leaves out

Real aggregators sum many likes in memory and write one increment per post every second or so, which cuts the writes for a hot post from thousands to one a second; the simulator writes the counter once per like, so the reference sizes Redis for every like. Splitting a hot counter over several keys (write sharding) and replicating a hot read key are not modelled. Redis here has no persistence: if it dies, the counters would have to be rebuilt from the stream, which is not tested.

## Things to try

- Give the first try's Cassandra 8 partitions and run the hidden test. Compare the average busy share with the errors.
- Set the reference's Kafka partitions back to 6 and run an ordinary evening.
- Read the counts from a cache in front of Cassandra but keep writing them there. Which half of the hot post's traffic still fails?
