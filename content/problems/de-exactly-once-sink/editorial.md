# Editorial

## Where the load goes

200 trips a second is little work for the trip service and for Kafka. Each trip costs the processor two writes, the balance in PostgreSQL and the row in the ledger, about 60 ms in all, and a slot waits for both. So a slot moves about 15 trips a second: 200 trips need about 14 busy slots, and Friday night's 400 about 27, plus the backlog each crash leaves. The Stream's partitions must match the slots, since a partition hands out one trip at a time.

The crash is the real question. The processor saves its place in the stream at every checkpoint. When it is killed, it restarts from the last one and processes every trip since then again. The ledger has dedup: a second row for the same trip id is dropped. The balance does not: the processor adds the trip's earnings to the driver's balance, and adding again adds again. So after a crash the ledger is right and the balances are too high, and the two no longer match. Exactly once is a property of the whole effect, not of one table: every sink the processor writes must turn a replayed record into a no-op. For a running total, that means storing the trip ids already applied and updating the balance only for a new one, in the same transaction.

A crashed consumer also holds its partitions. The stream waits for its session timeout (45 s by default) before it gives them to the restarted processor, and the trips on them wait too.

## The reference design

An AWS ALB sends the trip events to 2 Go App Servers, which publish them to an Apache Kafka Stream with 48 partitions and a Session timeout of 10 s. An Apache Flink Stream Processor with 12 instances (48 slots) and a Checkpoint interval of 10 s writes each trip to the PostgreSQL balances and to the Apache Iceberg ledger, both with "Idempotent writes (dedup)" on. This costs about $1,465 per month: $25 for the ALB, $140 for the App Servers, $153 for Kafka, $840 for Flink, $260 for PostgreSQL and $47 for the ledger's 2 TB.

On a normal evening the p95 from trip end to both writes is about 0.15 s, and the processor is about 29% busy.

"The earnings processor crashes" kills the processor at 50 s for 10 s, in a run of 120 s. The trips wait in Kafka and none are lost. On restart the processor processes the trips since its last checkpoint again, and both sinks drop the repeats: no trip is counted twice. The p95 rises to about 5.9 s while the backlog drains.

"Friday night" doubles the trips from 20 s to 70 s and kills the processor twice, at 35 s and at 55 s, for 5 s each. Each restart replays into both sinks, and both ignore the replays. The p95 reaches about 6.0 s, against a limit of 30 s.

The Session timeout of 10 s is the other change from the defaults. With the default 45 s, the partitions of the dead processor stay blocked long after it is back: the single crash still passes, with a p95 of about 6.3 s, but Friday night's two crashes in a rush push the p95 to about 34.5 s (verdict "SLO breach"). The checkpoint of 10 s doesn't change the duplicates (dedup makes them zero at any interval); it bounds how much work each restart redoes.

For the cost challenge, the search found a design at about 57% of the reference's cost ($835): one App Server, 5 Flink instances (20 slots) and Amazon Aurora PostgreSQL, with the same stream settings and both sinks idempotent. The target is 60% of the reference's cost.

## Why the first try breaks

A common first try has the same cards and the same capacity, the 10 s checkpoint and the 10 s session timeout. It trusts the ledger team: the ledger has dedup, so "the sink is idempotent". The balance update stays a plain increment. It costs the same $1,465 and passes "A normal evening": with no crash nothing is replayed.

When the processor crashes, it replays the trips since its last checkpoint. The ledger drops them; the balances add them again: about 1,981 trips counted twice (verdict "Dropped requests"; the limit is 0), each one a driver paid for a trip twice. On Friday night, two crashes during the rush replay about 4,969.

Checkpointing more often doesn't fix it. With a checkpoint every second the crash still counts about 238 trips twice, and Friday night about 820. The interval sets how many drivers are overpaid, never whether.

The point is this: a stream processor with checkpoints delivers each record at least once to each of its sinks, and after a crash some records more than once. Exactly once is the end-to-end effect, so it holds only when every sink applies a repeat as a no-op: an upsert keyed by the record's id where the sink is a table of rows, and a record of applied ids where the sink is a running total. One idempotent sink beside one that isn't still pays twice.

## What the simulator leaves out

The simulator counts a replayed record as a duplicate unless every data store the processor writes has dedup; it doesn't model a balance that is right in one table and wrong in the other, or the reconciliation that would find the difference. Exactly-once transactional sinks are not simulated: Flink's two-phase commit with the Iceberg sink and with a transactional database would be another way to the same effect, at the price of results that appear only at each checkpoint. Dedup is free here; a real table of applied trip ids costs a write and an index lookup per trip, and needs cleaning up after some days. Recovery itself (restoring state, rewinding the stream) takes no time, and the trip service's own retries are not modelled.

## Things to try

- Turn off dedup on the balances in the reference and run the crash with a Checkpoint interval of 1 s, 10 s and 60 s: the duplicates shrink with the interval but never reach zero.
- Set the reference's Session timeout back to 45 s and run "Friday night": the duplicates stay at zero, but the p95 climbs to about 34.5 s.
- Build the challenge design (5 Flink instances, one App Server, Aurora) and run "Friday night" to see how little room it has.
