## 1

Run "Everyone searches at once" and look at how busy the Search card is. Indexing and searching share the same shards. What happens to that number on a day when the logs triple too?

## 2

The stream can hold a backlog, but a backlog is exactly what this product can't afford: a batch waiting in the stream is a line nobody can find. The index must keep up with the busiest minute, not the average one. An Elasticsearch shard handles about 650 operations a second (13 servers at about 20 ms each), so count the writes and the searches at the worst moment and divide. Replicas take searches off the primary but never writes, so they don't help indexing.

## 3

Give the Elasticsearch card 6 shards. Keep the stream wide enough to feed them: a Kafka stream with 128 partitions, and 4 Celery Indexer instances with Concurrency per instance 32 (128 slots) and a service time of 5 ms. The Collector and the Search API can be the default 2 Go instances each, behind an AWS ALB.
