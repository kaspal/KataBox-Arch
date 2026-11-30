# Editorial

## Where the load goes

20 changes a second is light work for the API, PostgreSQL and Kafka. Change data capture adds nothing to the edit itself: the answer leaves at the commit, and the database publishes the change from its log afterwards. The work is the merge: each change closes one version and opens another in Redshift, about 300 ms. At 20 changes a second that is 20 × 0.3 = 6 merges in flight; during the CRM import, at 100 a second, it is 30. A processor slot waits for its merge, a Stream partition hands out one change at a time, and a Redshift node takes 8 merges at once, so all three must allow more than 30.

Freshness depends on when a change is merged. Merged as it arrives, a change reaches the dimension in under a second. Collected into batches, it waits for its batch: a nightly reload waits up to a day, and a tumbling window of 60 s waits up to 60 s plus the watermark delay. Batching doesn't save work here either: the same merges happen, only all at once.

Then the restart. A stream processor saves its progress at every checkpoint and, after a crash, merges every change since the last one again. In a history table that is not harmless: each replayed change closes the version it opened itself and opens a copy, so the customer has two current versions and their orders count twice. The merge must be idempotent, keyed by the change's position in the database log (its LSN), so a second merge of the same change does nothing.

## The reference design

An AWS ALB sends the edits to 2 Go App Servers, which write to PostgreSQL. PostgreSQL has a Publish edge (CDC) to an Apache Kafka Stream with 40 partitions. An Apache Flink Stream Processor with Window `none`, 2 instances and Concurrency per instance 20 (40 slots) consumes it, with a Checkpoint interval of 10 s, and merges each change into an Amazon Redshift Data Warehouse with 5 instances (40 merges at once) and "Idempotent writes (dedup)" on. This costs about $3,258 per month: $25 for the ALB, $140 for the App Servers, $260 for PostgreSQL, $153 for Kafka, $700 for Flink (20 slots per instance are billed as a machine five times the size) and $1,980 for Redshift.

On a normal day the p95 from commit to dimension is about 0.64 s, and the processor and the warehouse are each about 16% busy.

"Sales imports a CRM list" sends 5 times the changes (100 a second) from 20 s to 50 s, in a run of 90 s. 40 slots move about 130 merges a second, so the import fits: the processor and the warehouse are about 39% busy and the p95 stays at about 0.67 s.

"The merge job crashes and restarts" kills the Stream Processor at 50 s for 10 s, in a run of 120 s. The changes wait in Kafka, so none are lost. On restart the processor merges again everything since its last checkpoint, and the warehouse drops the repeats: no change is merged twice. The p95 rises to about 5.7 s while the backlog drains. Without dedup the same design merges about 209 changes twice; the 10 s checkpoint keeps the replay short, but only dedup makes it zero.

The Checkpoint interval of 10 s doesn't change the duplicates here (dedup makes them zero at any interval); it limits how much work a restart redoes, and so how long the backlog takes to drain.

For the cost challenge, the search found a design at about 47% of the reference's cost ($1,538): one App Server, Amazon Aurora PostgreSQL, one Flink instance of 20 slots and 3 ClickHouse nodes, still with dedup. The target is 50% of the reference's cost.

## Why the first try breaks

A common first try comes from the nightly reload and keeps its habit at a smaller scale: the same cards and the same capacity, but the processor collects changes in a tumbling window of 60 s and merges each minute's batch at once. The checkpoint stays at its default of 60 s, and dedup stays off ("the reload replaced the whole table, so repeats never mattered"). It costs the same $3,258.

It is stale from the start. On a normal day a change waits for its minute to end, then the watermark, then its turn in a batch of about 1,200 merges that arrive at the warehouse together: the p95 is about 63.8 s against a limit of 30 s (verdict "SLO breach"). The batches also overflow the warehouse's queue at each flush (about 484 merges refused and retried by the stream). During the CRM import the p95 is about 62.5 s.

The restart adds the second failure. The crash comes at 50 s, before the first checkpoint at 60 s, so the processor merges everything since the start again: about 1,000 changes merged twice (verdict "Dropped requests"; the limit is 0), each one a customer with two current versions.

A shorter window helps freshness but doesn't fix the design. With a window of 20 s the p95 is about 24.2 s on a normal day and 25.1 s during the import, under the limit but most of it, and the restart still merges changes twice without dedup.

The point is this: a slowly changing dimension needs every change, once, soon. Change data capture gives every change in order; merging each one as it arrives keeps the dimension fresh; and a merge keyed by the change's log position makes the replays of a restart harmless.

## What the simulator leaves out

The simulator doesn't keep versions: a merge is one warehouse write of about 300 ms, while a real type 2 merge updates the old version and inserts the new one, often in a single MERGE statement. Real warehouses prefer small batches to single-row merges, and teams often merge every few seconds; the simulator charges every merge the same, so batching here only costs freshness. The order of a customer's changes is kept by the stream, which the simulator checks; a design that lost the order (more than one stream, or no key) isn't modelled. Dedup is free here; a real idempotent merge needs the log position stored with each version and a check on every write. The nightly reload itself isn't simulated: it is the old system the statement describes.

## Things to try

- Change the reference's Window to `tumbling` with a Window length of 20 s. The p95 rises to about 24 s, close to the limit, and each batch reaches the warehouse at once.
- Turn dedup off in the reference and run the restart: about 209 changes are merged twice with a 10 s checkpoint.
- Give the reference 3 Redshift instances and 24 slots, and run the CRM import: compare how busy the warehouse is with the reference's 39%.
