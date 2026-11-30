## 1

A nightly reload is a batch of a day. Merging changes in batches of a minute is still a batch: ask how long the last change of a batch waits before it reaches the dimension. Then ask what the dimension sees when the merge job restarts and goes back to its last checkpoint.

## 2

With a tumbling window, a change waits for its window to close plus the watermark: a 60 s window alone breaks a 30 s limit. Merge each change as it arrives (Window `none`). Then size for the CRM import: 100 changes a second × 0.3 s is 30 merges in flight, so give the processor, the Stream's partitions and the warehouse room for more than that. Finally, a replayed change must not open a second version: make the merge idempotent.

## 3

Keep the ALB, 2 Go App Servers and PostgreSQL, with a Publish (CDC) edge to an Apache Kafka Stream of 40 partitions. Use an Apache Flink Stream Processor with Window `none`, 2 instances, Concurrency per instance 20 and Checkpoint interval 10 s. Merge into an Amazon Redshift Data Warehouse with 5 instances and "Idempotent writes (dedup)" on.
