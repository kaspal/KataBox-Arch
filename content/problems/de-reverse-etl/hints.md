## 1

The CRM takes 10 calls a second from you, whatever your design does. On a normal day you send 4. During a rescore the Scheduler publishes 16 a second for half a minute. Where do the other 6 a second go if the connector sends everything it receives?

## 2

You can't make the CRM faster, but you decide how many calls are in flight. Each connector slot makes one call at a time and holds the batch for about 0.75 s, so a slot sends about 1.3 calls a second. Pick a slot count that stays under 10 calls a second even when the Queue is full, and let the Queue hold the rest of the rescore. Then check the other side: with too few slots, the backlog takes more than a minute to clear.

## 3

An Airflow Scheduler publishes to an Amazon SQS Queue, wired with Publish to a Dead-Letter Queue. A Kafka Connect Data Connector with 1 instance and a Concurrency per instance of 6 consumes it, reads a Snowflake Data Warehouse with a Query edge and calls the CRM. Six slots send about 8 calls a second at most.
