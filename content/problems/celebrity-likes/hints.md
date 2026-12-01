## 1

A partitioned database spreads its keys over its partitions, but each key lives on exactly one of them. What happens when one key gets almost half of all the traffic? Would more partitions help that key?

## 2

The hot post's counter needs a home whose capacity isn't split by key: an in-memory store, where one key can use the whole card. Write the counters there from the stream's consumers, and read the counts from the same place, because the hot post's reads are just as concentrated as its likes. Then size the stream: it hands out one message per partition at a time, so its partitions cap how many likes are counted at once.

## 3

Put an AWS ALB in front of 5 Go App Servers that publish each like to a Kafka stream with 32 partitions. 4 Celery workers with 1 ms of work per like (32 slots, one per partition) consume it and write the counter into a Redis Cache used as a store, with a TTL of 86,400 s. The App Servers read the counts from the same Redis. No database is needed for the counters.
