# Editorial

## Where the load goes

At 800 requests a second, 760 are batches to index and 40 are searches. Both end at the same place: the Elasticsearch index. Each operation lands on one shard, and a shard has 13 servers that take about 20 ms per operation, so one shard handles about 650 operations a second. The default card has 2 shards: about 1,300 a second.

That is enough for a normal day (800) and even for "Everyone searches at once" (760 writes + 240 searches = 1,000). The hidden test is the hard one. "A bad deploy floods the logs" keeps searches at six times their usual rate all test long, and from 20 s in, for 40 s, triples all traffic: 2,280 writes and 720 searches a second, about 3,000 operations on the index. Two shards fall behind by about 1,700 operations every second. The stream holds the batches safely, but a batch waiting in the stream is a log line nobody can search, at the moment everyone is searching.

So the index is sized for the worst minute: 3,000 ÷ 650 ≈ 4.6 shards at 100% busy. Six shards give 3,900 a second, about 77% busy at the peak of the flood.

The pipeline in front of the index has to keep up too. A stream hands out one batch per partition at a time, and a batch holds its partition for about 27 ms (the hop, the Indexer's 5 ms and the write). At 2,280 batches a second that is about 60 batches in flight on average, and more in bursts. 128 partitions, with an Indexer slot for each, leave room.

## The reference design

An AWS ALB sends batches to the Collector (2 Go instances) and searches to the Search API (2 Go instances). The Collector publishes each batch to a Kafka stream with 128 partitions. Four Celery Indexer instances, each with 32 slots and a service time of 5 ms, consume the stream and write to an Elasticsearch card, the Log index, with 6 shards. The Search API queries the same card.

It costs about $1,488 per month: $750 for Elasticsearch, $280 for the Indexers, $153 for Kafka, $140 each for the Collector and the Search API, and $25 for the ALB. A normal day has a p95 of about 72 ms (batches measured until indexed), with the index about 25% busy. "Everyone searches at once" has the same p95, with the index about 31% busy.

"A bad deploy floods the logs" has a p95 of about 89 ms, no errors and nothing lost. The index never builds a backlog: every batch is searchable well under a second after it arrives, all through the flood.

Props changed from their defaults:
- **Elasticsearch shards 6** (default 2). Shards are where indexing throughput comes from. In tuning, 3 shards failed the hidden test with a p95 of about 38.9 s and 4 shards with about 17.6 s; 5 passed at about 6.0 s, too close to the 10 s limit. Each shard adds $125 a month.
- **Kafka partitions 128** (default 6). The partitions cap how many batches are being indexed at once. With 64, the index has room but the stream doesn't feed it fast enough: the hidden test's p95 rises to about 7.7 s.
- **Indexers: 4 instances, Concurrency per instance 32, service time 5 ms** (defaults 2, 8 and 100 ms). Parsing a batch is quick; most of an Indexer's time is spent waiting on Elasticsearch, so 32 threads per instance fit on one machine. 4 × 32 = 128 slots, one for each partition.

A replica is not the answer here. A second Elasticsearch card wired with Replicate takes searches, but every write still goes to the first card. In tuning, 4 shards plus a 4-shard replica passed the hidden test only just (a p95 of about 9.7 s) and cost about $1,738, more than the reference.

## Why the first try breaks

The obvious first try is the same pipeline with Elasticsearch left at its default 2 shards. It costs about $988 per month and passes both visible tests: a p95 of about 75 ms on a normal day, and about 98 ms when everyone searches, with the index already about 92% busy.

When the bad deploy floods the logs, 2 shards can index about 1,300 operations a second against about 3,000 arriving. The backlog grows by tens of thousands of batches, and it is still draining when the run ends. The p95 reaches about 66 seconds. Searches suffer too: they queue behind the writes on the same shards, the Search API's queue fills, and about 3.1% of all requests fail. The index is about 98% busy. Nothing is lost; the stream keeps every batch. But for the engineers trying to understand the bad deploy, the newest logs are a minute late, and some of their searches fail.

The point is this: in a search system, indexing and querying share the shards, and the busiest minute is also the one with the most searches. Size the shards for that minute's writes plus its searches. A stream protects the data, not its freshness.

## What the simulator leaves out

Here each search goes to one shard. A real log search asks every shard and merges the answers (scatter-gather), so more shards make each search do more work; the simulator doesn't charge for that. Elasticsearch replica shards inside one card are not simulated (the Replicas prop doesn't change the result), and the refresh interval that real indexes wait before a write becomes searchable is left out. Retention, log volume in bytes and the size of the index on disk are not measured.

## Things to try

- Set the shards back to 2 and run "Everyone searches at once". Watch how busy the index is, then imagine the logs tripling.
- Cut the stream to 64 partitions and run the hidden test. The index has room to spare; look at the stream's backlog instead.
- Try 4 shards with a 4-shard replica, and compare its cost and its hidden-test p95 with 6 shards on one card.
