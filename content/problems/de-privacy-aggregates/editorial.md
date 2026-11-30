# Editorial

## Where the data goes

Two rules pull in opposite directions. The raw ride events must be stored only in the EU. The group's KPIs must be stored in the US. Something has to cross the border, and the question is what.

Follow a ride event. It is published to a stream, which stores it, and written to the lake, which stores it again. Both must be in a Region tagged `eu`. The KPI warehouse must be in a Region tagged `us`. So the raw pipeline lives in the EU, the warehouse in the US, and the only thing that may travel between them is what the privacy team cleared: the hourly counts and sums per city, with no rider in them.

That decides where the aggregation runs. If the raw events go to the US first and are aggregated there, the copy itself breaks the rule, however briefly the US keeps it. If the rollup runs in the EU, next to the lake, it reads the raw events where they are and sends only its result across. Each of its 150 tasks reads its city from the lake and writes one row of KPIs to the warehouse, a 70 ms hop away.

Then the size. A Stream Processor slot holds each event for about 60 ms, until it is in the lake. At 1,000 events a second that is about 60 busy slots; at the evening peak, 2,000 a second, about 120. A Flink instance has 4 slots, and the stream needs at least as many partitions as there are busy slots.

## The reference design

A Region **eu-central** (Residency tag `eu`) holds the raw pipeline: an AWS ALB, 2 Go App Servers (the collectors), an Apache Kafka Stream with 256 Partitions, an Apache Flink Stream Processor with 40 Instances (160 slots) and an Apache Iceberg Lakehouse Table, wired in that order. In the same Region, an Apache Spark on Amazon EMR Batch Compute card with 1 instance (4 executors) is wired with Query to the lake and with Query to the warehouse. A Region **us-east** (Residency tag `us`) holds an AWS ALB, 2 Go App Servers for the dashboard and a Snowflake Data Warehouse with the KPIs. The Client calls both ALBs: only the EU path reaches a stream, and only the US path reaches the warehouse, so each kind of request finds its own.

It costs about $5,154 per month: $2,800 for the Flink card, $1,460 for the warehouse, $236 for the lake, $175 for the Batch node, $153 for Kafka, $280 for the four App Servers and $50 for the two ALBs. The changed props: the Kafka partitions (6 by default) and the Flink instances (2 by default) are sized for the evening peak; the Batch card has 1 instance instead of 4, because one node finishes the rollup in time.

"A regular afternoon, with the hourly rollup" runs with an event p95 of about 146 ms, no errors and no residency violations. The Flink card is about 39% busy over the test, and the rollup finishes about 193 s after it starts, inside its 300 s. "Evening peak: twice the traffic for three minutes" keeps the p95 at about 146 ms; the rollup finishes in about 191 s, and there are no violations.

Why 40 Flink instances? With 30 (120 slots) the evening peak needs about as many slots as there are: the backlog grows and the p95 reaches about 6.4 s. With 24 it reaches about 50 s. 40 leave the peak about a third of the slots to spare.

For the cost challenge, a proof design comes in at 62% of the reference's cost, under the 65% target. It keeps the same Regions and the same rollup, writes the KPIs to a ClickHouse Data Warehouse ($250 a month against Snowflake's $1,460), runs one App Server in each Region and cuts the Flink card to 31 instances (124 slots). What it gives up is the margin: at the evening peak its slots are nearly all busy, just above the 30 instances that fail.

## Why the first try breaks

A common first try copies what the group already does for its US businesses: the EU collectors forward every event to the group's central pipeline in us-east, where a Kafka stream, a Flink card and a raw lake feed a Spark rollup next to the KPI warehouse. It is the same cards, at the same size, so it costs the same $5,154 a month. Its event p95 is about 217 ms, a little slower, because every publish crosses the ocean.

It fails "A regular afternoon, with the hourly rollup" and "Evening peak: twice the traffic for three minutes" in the same way: Dropped Requests, for residency violations. Every raw event is accepted by a stream in us-east and written to a lake in us-east, two violations each, about a thousand events a second. The latency is fine and nothing is lost; the data is simply in the wrong place. Aggregating it in the US afterwards doesn't undo the copy.

Other first tries:

- **Everything in the EU.** Moving the warehouse into eu-central keeps every raw event in the EU, but the KPI dashboard is then served from the EU, against the group's rule: Dropped Requests in both tests.
- **A smaller stream processor.** 30 Flink instances pass the regular afternoon but not the evening peak (p95 about 6.4 s), as above.

## What the simulator leaves out

The simulator checks where data is stored: streams, data stores and caches. It doesn't check where data is processed. A Spark card in us-east that reads the EU lake directly passes the tests here, with the same numbers as the reference, but it pulls every raw event across the border to aggregate it; a real privacy rule usually forbids that too, which is why the statement asks you to keep the processing in the EU. The rollup's output is declared free of personal data; in reality, small groups can still identify people (one ride in a small town at 3 a.m.), and teams suppress or coarsen such cells before export. Every rider here is in the EU, so every event goes to the EU collectors; a company with riders on several continents would also need to route each event by where its rider is. The rollup reads its city's events in one call; the hour's scan, file layout and partitioning are left out. Backups, logs and metrics aren't checked. Prices are the registry's teaching figures, and the rule is the statement's, not legal advice.

## Things to try

- Move the reference's Spark card into us-east and run both tests. It passes here; explain why it shouldn't.
- Give the reference's Flink card 30 instances and run the hidden test: watch the stream's backlog grow during the peak.
- Move the warehouse into eu-central and run the visible test: which request type now breaks the rules?
