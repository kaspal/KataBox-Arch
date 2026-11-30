# Editorial

## Where the load goes

The bytes are the easy part. Each data node card (MinIO here) has about 1,000 request slots and answers in about 50 ms, so two cards take a normal day's 5,400 reads and writes at about 16% busy each.

The key index is the hard part, because every request goes through it. A read looks a key up once, a metadata check once, and a write twice (reserve, then commit). On a normal day that is 3,600 + 600 + 2 × 1,800 = 7,800 index operations a second.

The hidden test, "One customer floods a single bucket", runs for 60 seconds with 5 times the writes: 9,000 writes a second, so 18,000 index writes plus 4,200 index reads, about 22,200 index operations a second. It also makes popularity steeper (Zipf 1.0 instead of 0.8): the flooded bucket's objects are the busiest keys. Most of the new load is writes, and in a SQL database every write goes to the one primary.

## The reference design

An AWS ALB spreads requests over the storage front-end (Go, 20 instances). The front-end keeps the key index in Cassandra with 6 partitions and the bytes on two MinIO data node cards.

The index is partitioned by a hash of the full object key. So even when one bucket takes most of the writes, its objects land on all 6 partitions, and each partition takes about a sixth of the load. A partition still holds whole keys, so the busiest objects pile onto whichever partition owns them; that is why the reference keeps headroom instead of running the partitions near full.

It costs about $3,065 per month: Cassandra $1,500, the front-end $1,400, the data nodes $140 and the ALB $25. "A normal day" passes with no errors and a p95 of about 146.0 ms (set by the data nodes, not the index). Cassandra is about 15% busy, the front-end about 32%.

"One customer floods a single bucket" passes with no errors and a p95 of about 151.9 ms. Cassandra is about 42% busy on average, the front-end about 75% and each data node card about 38%.

These props differ from their defaults:
- **Cassandra partitions 6** (default 4). With 4 the flood still passes, but Cassandra averages about 63% busy, and the partition holding the busiest keys runs hotter than that. With 2 it fails with about 24.6% errors.
- **Front-end instances 20** (default 2). Each request holds a front-end slot while the index and a data node answer, about 60 ms for a read or write. The flood brings about 13,200 requests a second, so it needs several hundred slots busy at once; 20 Go instances have 1,280.

A sharded SQL index works for the same reason. PostgreSQL with 4 shards (about $2,605 per month for the whole design) passes the flood with the index about 36% busy. The idea is the partitioning, not the product.

## Why the first try breaks

The obvious first design is the same front door, front-end and data nodes, with the key index in one PostgreSQL database. It costs about $1,825 per month and passes "A normal day" with a p95 of about 151.9 ms. PostgreSQL is already about 50% busy.

The flood breaks it. 22,200 index operations a second meet one database with 100 connections and about 5 ms per operation. PostgreSQL is 100% busy and drops requests, and about 35.3% of all requests fail. Nothing is wrong with the data nodes: they are about 29% busy.

Read replicas don't save it. With two replicas (about $2,345 per month) reads move off the primary, but the 18,000 writes a second still all go to it: the primary is 100% busy, the front-end runs out of slots waiting for it, and about 18.7% of requests fail.

DynamoDB is a partitioned store too, but it fails in a different way. With 32 partitions its per-request price puts the design at about $8,887 per month, over the budget, and the flood still fails with about 19.0% errors: a DynamoDB partition takes about 900 writes a second in this model, and the busiest keys of the flooded bucket need more than one partition can give.

The point is this: an object store is a key index with bytes attached. Every request goes through the index, so the index, not the disks, sets the limit, and a write burst from one tenant has to spread over many machines.

## What the simulator leaves out

Real object stores keep the index sorted by key so that listing a prefix is cheap, which puts a hot prefix on one range; they detect hot ranges and split them, which takes minutes. The simulator hashes keys over partitions, as a hash-partitioned index would, so listing a bucket isn't modelled (that would need a scatter over every partition). The bytes' size and the network aren't modelled either: a large write takes the same time as a small one. Replicating the bytes over several data nodes for durability, and garbage-collecting writes that reserved a key but never committed, are left out.

## Things to try

- Set the reference's Cassandra partitions to 2 and run the hidden test.
- Swap the index for PostgreSQL with two read replicas. Which card is full, and why don't the replicas help?
- Try PostgreSQL with 4 shards instead of Cassandra. Compare the cost and the busy share.
