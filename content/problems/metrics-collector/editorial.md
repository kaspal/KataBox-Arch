# Editorial

## Where the load goes

9,500 agents push a batch every 5 seconds: about 1,900 writes a second, plus about 100 dashboard and alert reads. That is small for a Time-Series Database. A Mimir node writes far more than that, and on a normal day the database is about 2% busy. Throughput is not the problem.

Series are. 1,500,000 active series need two nodes to stay under the limit of 1,000,000 each. When a deploy puts a user id in a label, the series become 15,000,000. On two nodes that is 7,500,000 each, almost four times the 2,000,000 at which a node refuses writes. To keep every node under twice its limit you would need 8 nodes, about $1,472 a month for the database alone, more than the whole budget. And the accident lasts about 20 seconds.

So the question is not how to make the database take the explosion. It is where the samples wait while the database refuses them.

## The reference design

The agents send everything to an NGINX Load Balancer and a Go App Server, the collector gateway, with its 2 default instances. The gateway publishes each push to an Apache Kafka Stream with 96 partitions and answers the agent at once. Four Celery Workers, the TSDB writers, consume the stream and write to a Grafana Mimir Time-Series Database with 2 instances. The gateway also serves the dashboard reads straight from the database.

It costs about $966 per month: $368 for the database, $280 for the writers, $153 for Kafka, $140 for the gateway and $25 for the Load Balancer. A normal day has a p95 of about 29 ms from the push to the database, and the writers are about 26% busy.

"Every agent restarts and flushes its buffer" sends 3 times the pushes for 10 seconds. The writers rise to about 34% busy and the p95 stays at about 29 ms.

"A deploy adds a label with a user id" multiplies the series by 10 from 15 s in, for 20 s. Both database nodes refuse every write for those 20 seconds. The agents see nothing: the gateway only publishes. Each failed record stays in its partition and is retried with a growing backoff, and the records behind it wait in Kafka. When the change is rolled back, the retries succeed and the writers drain the backlog. Nothing fails and nothing is lost. The samples from the explosion arrive late: the p95 for the test is about 31 s, under the 60 s it allows, and the writers are about 55% busy over the test as they catch up.

Props changed from their defaults:
- **Stream partitions 96** (default 6). A stream hands out one record per partition at a time. With 6 partitions only 6 pushes are written at once, about 900 a second: a normal day already builds a backlog, with a p95 of about 55.5 s.
- **Writers: 4 instances, concurrency 16, service time 5 ms** (defaults 2, 8 and 100 ms). Decoding a batch and forwarding it takes a few milliseconds, not a 100 ms task. 64 slots let the writers drain the restart burst and the backlog after the rollback. With concurrency 8 the restart burst queues in Kafka, and that test fails with a p95 of about 5.0 s.
- **Database instances 2** (default 1). 1,500,000 series on one node is over its limit every day, and its writes run four times slower. Two nodes keep each one under the limit.

For the cost challenge, a proof design costs $642, 66% of the reference. It keeps the stream but runs one gateway instance, three writer instances and a single database node. In these tests one node over its series limit still writes fast enough, because the database has plenty of write throughput to spare; what it gives up is the headroom of running under the limit every day.

## Why the first try breaks

The obvious first try has the gateway write each push straight to the same two-node Mimir database: no stream and no writers. It costs about $533 and passes both visible tests, with a p95 of about 22 ms.

Then the label explosion hits. Each node holds 7,500,000 series and refuses every write. The gateway passes the refusal to the agent, and the agent drops the batch: about 31.5% of all requests in the test fail, every push for 20 seconds. The dashboards keep working, but they show a 20-second hole in every metric, exactly when someone is trying to understand what the deploy did.

A bigger database is the other way out, and it doesn't fit. The same direct design with 8 database nodes passes all three tests, at about $1,637 a month, over the $1,300 budget.

The point is this: a cardinality explosion is a matter of when, not if, and no affordable database absorbs it. A stream between the collector and the database turns a refused write into a late one. The agents never wait on the database, and the samples are written once the bad label is rolled back.

## What the simulator leaves out

Real collectors also defend the database directly: per-tenant series limits, relabel rules that drop a bad label at the gateway, and alerts on the series count. Real agents also buffer and retry for a short while before they drop a batch. A batch here is one write, and its samples are not counted one by one. The test rolls the deploy back after 20 s; in real life that takes minutes, and the stream's retention (hours) is what makes the wait safe. Alert rules that read during the backlog see gaps until it drains; the simulator does not measure that.

## Things to try

- Remove the stream from the reference and wire the gateway to the database. Run the hidden test and compare the errors with the late samples.
- Set the database to 8 instances in the naive design. It passes every test; look at the cost.
- Lower the writers to concurrency 8 and run the restart burst. Watch the backlog build in Kafka.
