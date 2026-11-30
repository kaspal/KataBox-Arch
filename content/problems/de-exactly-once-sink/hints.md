## 1

The ledger is safe. Follow one trip that the processor handled a few seconds before it crashed: after the restart, what does it do to that trip again, and what does each of the two tables see?

## 2

A restart replays every trip since the last checkpoint into both sinks. The ledger drops the repeat because it is keyed by trip id; the balance adds the earnings again. A shorter checkpoint only makes fewer drivers overpaid, never none. The balance must remember which trips it has applied. Then capacity: 200 trips a second at about 15 per slot is about 14 busy slots, twice that on Friday night, and a crash leaves a backlog on top; and a dead consumer's partitions wait for the Session timeout.

## 3

Keep the ALB and 2 Go App Servers. Use an Apache Kafka Stream with 48 partitions and a Session timeout of 10 s, and an Apache Flink Stream Processor with 12 instances (48 slots) and a Checkpoint interval of 10 s. Turn on "Idempotent writes (dedup)" on the PostgreSQL balances as well as on the Iceberg ledger.
