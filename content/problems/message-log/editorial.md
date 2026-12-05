# Editorial

## The width of the log

An event holds its partition from the moment a consumer takes it until its ledger write is done: the 10 ms of work, the write, and the hops in between. On a normal hour about 20 events are in flight at any moment. On payday, at 2.5 times the traffic, about 52 are.

Two numbers cap that. The Stream hands out at most one event per partition, so the partition count is a hard ceiling. And each in-flight event needs a consumer slot. The smaller of the two is how wide the log really is. Consumer slots above the partition count never get an event; partitions above the consumer slots never get read.

A crash adds a third number. When the consumers die, the events they were applying don't come back at once: the log keeps them, and their partitions, until each consumer's session times out (45 s by default). The consumers can restart in seconds and still find a good part of the log's width locked.

## The reference design

A Go Producer API (2 instances, the default) appends to a Kafka Stream with 96 partitions, raised from the default 6, and a session timeout of 10 s, lowered from 45 s. Four Celery Worker cards, Ledger consumer 1 to 4, consume it: 3 instances each at the default 8 slots, 96 slots in all, one for each partition, and a service time of 10 ms. They write to a PostgreSQL ledger. The design costs about $1,393 per month: $840 for the consumers, $260 for PostgreSQL, $153 for Kafka and $140 for the API.

96 partitions is close to twice the payday peak of about 52 in flight. On "A normal hour" and on "Payday" the p95 is about 47 ms, and the consumers are about 22% and 36% busy.

"The consumers crash and restart at the payday peak" kills every consumer 30 seconds in, during the payday surge, and brings them back 5 seconds later. While they are down nothing is applied, and about 12,500 events pile up in the log. When they return, the events they were holding when they died still keep their partitions until the 10-second session timeout runs out, so for those seconds the log is narrower than the backlog needs. Then the whole width is back and the backlog drains. The p95 is about 6.0 s, inside the test's 15 s, and nothing is lost.

The two changes support each other. With the default session timeout of 45 s, the same 96 partitions fail the crash test: the locked partitions stay locked through the rest of the surge, and the p95 is about 19.4 s. With a 10 s timeout, 64 partitions still pass (about 9.3 s), and with 128 partitions even the 45 s default passes (about 4.4 s). Width and a short timeout are two ways to buy the same thing: room left for the backlog while a crash is being sorted out. The reference takes some of each. A real session timeout can't go much lower than 10 s: a consumer that pauses for a long garbage collection or a slow write would be thrown out of the group and its partitions moved for nothing.

For the cost challenge, a proof design comes in at $903, 65% of the reference: the same Stream settings with 7 consumer instances instead of 12, one API server and an Aurora PostgreSQL ledger. The reference keeps a slot for every partition, so the payday peak leaves the consumers well under half busy.

## Why the first try breaks

A common first try keeps the Stream close to its defaults, with 24 partitions and the 45 s session timeout, and two consumer cards of 2 instances each: 32 slots, costing about $833. It passes "A normal hour" with a p95 of about 50 ms. Its consumers report 65% busy, but 8 of their 32 slots can never get an event: there are only 24 partitions.

On payday about 52 events want to be in flight and only 24 can. The backlog grows for the whole surge, and the p95 is about 46.5 s.

The crash at the peak is worse. The surge backlog and the outage pile up, the partitions the dead consumers held stay locked for 45 s, and the log's buffer fills: it starts refusing appends. About 2.2% of the events fail at the Producer API, and the p95 of the rest is about 89 s.

Fixing one number is not enough:
- Raising only the partitions to 96 still fails payday, with a p95 of about 24.2 s: the 32 consumer slots are now the ceiling, and they are 92% busy.
- Raising only the consumers to 2 cards of 6 instances, 96 slots, changes nothing on payday (about 46.5 s): 72 of those slots wait for a partition that never comes, and the bill grows to about $1,393.

The point: in a partitioned log, the partitions are the parallelism. Set them above the consumers you will need on your worst day, give the consumers enough slots to use them, and keep the session timeout as short as your consumers can safely live with, because a crash takes the partitions it held with it until the timeout says otherwise.

## What the simulator leaves out

The simulator doesn't place each account on a particular partition. Its log is one line with a ceiling of one in-flight event per partition, and a crash locks the partitions of the events that were in flight, not every partition the dead consumer owned. In a real log the dead consumer's whole share stops until the group rebalances, so a crash costs more there, and a hot account can make one partition the bottleneck however many there are. Kafka partitions are free here; in real life each one costs broker memory and file handles and makes a rebalance slower, so thousands of partitions are not free. Real consumers also commit their position in batches, so after a crash some events are applied twice: a ledger needs idempotent writes, keyed by the event id.

## Things to try

- Set the reference's session timeout back to 45 s and run the hidden test.
- Drop the partitions to 64 with the 10 s timeout, then to 48, and watch payday.
- Merge the four consumer cards into one card of 12 instances. The slots are the same; compare the payday p95 and the cost.
