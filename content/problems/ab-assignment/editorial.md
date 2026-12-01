# Editorial

## Where the load goes

At 10,000 requests a second, 9,800 ask for a user's variants and 200 bring a batch of exposures. On a big launch, 2.5 times that: 24,500 variant requests a second.

The variant has to be sticky: the same user, the same variant, every time. The obvious way to get that is to store each user's assignment and read it back, which puts a database lookup in front of every page view. But stickiness doesn't need storage. A hash of the user's id and the experiment's id always lands in the same bucket, and the experiment's rules say which buckets get which variant. With the rules in memory, the App Server answers with no call at all. The rules change a few times a day, which is what a config service is for: it pushes each change to every App Server, and no request waits for it.

The exposures are the other half. 200 batches a second is not much, but they are written, not read, and they belong where the data team works: the lake. They can wait a little; a page view can't wait for them. They are only 2% of the requests, so the p95 never sees them: the p99 limit of 1,000 ms is where a slow exposure pipeline shows.

## The reference design

A Client goes through an AWS ALB to 3 Go App Servers. They hold the experiment rules in memory, delivered by a LaunchDarkly Config card beside them, and compute each assignment from a hash: the assignment request makes no call. Exposure batches are published to an Apache Kafka Stream with 96 partitions; Kafka Connect, 3 instances with a concurrency of 32 (96 slots), consumes them and writes them to an Apache Iceberg Lakehouse Table. This costs about $854 per month: Iceberg storage $236, the App Servers $210, Kafka Connect $210, Kafka $153, the ALB $25 and LaunchDarkly $20.

The props changed from their defaults: 3 App Server instances, to carry the launch (about 55% busy at 2.5 times the traffic); 96 partitions on the Stream, because a stream hands out one message per partition at a time and a batch takes about 0.12 s in Kafka Connect, with its own work and the write to the lake, so the default 6 partitions would load fewer than 50 batches a second, a quarter of what arrives; and Kafka Connect's concurrency of 32 (from 4), so its slots match the partitions.

"A normal day" passes with a p95 of about 18.6 ms, a p99 of about 120 ms (the exposures) and no errors; the App Servers are about 31% busy and Kafka Connect about 26%.

"A big launch: 2.5 times the traffic for 30 s" passes the same way, with a p95 of about 18.6 ms and no errors. The App Servers reach about 55% busy and Kafka Connect about 45%: more page views only mean more hashing.

"The database is down for 20 s" kills every SQL and NoSQL card from 20 s to 40 s. The reference has none on the request path, so nothing happens: no errors, the same p95.

"The lake table is slow for 20 s" adds 2 s to every write into the Lakehouse Table from 20 s to 40 s. The batches wait in the Stream while Kafka Connect works through them (about 59% busy over the run), and they land when the table is fast again. The page views never notice: the p99 is about 217 ms, with no errors and no lost batches.

For the cost challenge, the search found no design under 80% of the reference's cost that passes every test (its best was 98%), so this problem has no challenge. The App Servers carry the launch, and the Stream, the loader and the lake table carry the exposures; dropping any of them fails a test.

## Why the first try breaks

A common first try stores each user's assignment in PostgreSQL: the App Server reads it on every page view and writes each exposure batch into the same database. It uses the same ALB and 3 Go App Servers, costs about $495, and passes "A normal day" with a p95 of about 28.8 ms. PostgreSQL is already about 65% busy and the App Servers about 71%, because each one now holds its slot while it waits for the database.

On the big launch, 24,500 lookups a second arrive. Each holds an App Server slot for a database round trip, the App Servers run out of slots and drop requests, and 31.4% of the requests in the run fail. Adding a read replica ($755 in all) halves the database's load, but the App Servers still wait on every lookup and the launch still fails with 31.2% errors.

When the database is down for 20 s, every page view in those 20 s fails, because every page view needs it: 33.2% of the run's requests fail. The replica doesn't help here either: the test takes down every database card.

A second try learns half the lesson: it computes assignments in the App Server, but writes the exposure batches into the Lakehouse Table itself, inline. It costs about $491 and passes the first three tests. When the table slows down, each write holds an App Server slot for over 2 s; 200 batches a second hold about 400 slots, more than the 192 that 3 App Servers have, so page views can't get a slot, and 19.5% of the requests fail.

The point is this: sticky doesn't mean stored. Compute the assignment from a hash and rules held in memory, so no database stands in front of every page view, and send the high-volume exposure log through a stream, so a slow store only delays the analysis.

## What the simulator leaves out

The Config card is not on any request's path here: it stands for the rules each App Server holds, and a push of new rules is not simulated in this problem. Changing an experiment's traffic split moves some users between variants; real platforms keep the hash stable and only move the buckets that change. Targeting rules (country, plan, new users only), mutual exclusion between experiments and the statistics of the results are not simulated. Each exposure batch is one write of about 16 KB; file sizes and compaction in the lake are not judged in this problem.

## Things to try

- Wire the reference's App Servers straight to the Lakehouse Table, remove the Stream and Kafka Connect, and run "The lake table is slow for 20 s". Watch the App Servers' slots.
- Set the Stream back to 6 partitions and run "A normal day". Which card is the cap now, and where does the p99 go?
- Add PostgreSQL to the reference and wire the App Servers to it. Even with no other change, what happens to the p95, and to "The database is down for 20 s"?
