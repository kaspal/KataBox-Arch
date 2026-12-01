## 1

If every check and every impression touches the campaign's row in the database, where does a big brand's launch land? Would more shards change which shard holds that one row?

## 2

Take the budget out of the request path. The ad servers only need to read a number, and a cache can answer that. Spend can go on a stream, and a Stream Processor can add it up by campaign in short event-time windows and write the remainder. Keep the windows short so the budget stays close behind; let late in-app spend update a closed window instead of waiting for it.

## 3

6 Go ad servers read a Dragonfly Cache (TTL 86,400 s) and publish spend to a Kafka stream. A Flink Stream Processor (2 instances) consumes it with tumbling windows of 1 s, a watermark of 1 s and an allowed lateness of 60 s, and writes to the same cache.
