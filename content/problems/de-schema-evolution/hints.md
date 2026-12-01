## 1

Follow one bad event. The order service publishes it and moves on: as far as it knows, all is well. The tracking updater can't decode it and won't skip it. What happens to the events behind it in the same partition, and how many partitions does a fifth of 400 events a second reach?

## 2

Rolling the release back stops new bad events, but the ones already in the stream stay there, at the head of their partitions. The fix is to keep them out of the stream in the first place. The Stream card can check every message against a schema registry at publish: an incompatible event is refused there, and the order service gets an error at once, where the team that made the change can see it.

## 3

An AWS ALB in front of 2 Go App Servers publishing to an Apache Kafka Stream with 96 Partitions and "Check schemas at publish (schema registry)" on. 12 Celery Workers (96 slots) consume it and write to an Amazon DynamoDB table with a Query edge.
