# Editorial

## Where the load goes

Each of the two large domains loads about 7.7 batches and runs about 7.7 dashboard queries a second. A load holds a warehouse slot for about 0.3 s and a query for about 0.35 s (300 ms plus 0.05 GB at 1 GB/s), so a large domain keeps about 5 of a Snowflake instance's 8 slots busy. Marketing, on a normal day, keeps less than one busy. One instance per domain, or two shared instances for the whole company, carries a normal day.

The two hidden tests ask what a bad day in one domain does to the others.

When a warehouse is down for 30 s, every dashboard query on it fails. On one shared warehouse that is every domain's dashboards: half of the requests, for a quarter of the test, about 12.5%, against a limit of 10%. On a domain's own warehouse it is only that domain's dashboards: for Orders, about 24% of the requests for a quarter of the test, about 6%. The loads don't fail in either case: they wait in the Stream and the connector retries them.

At month-end, Marketing runs about 3 analyses a minute, each scanning 10 GB. A warehouse's instances share their scan rate among the queries running on them, so a small dashboard query that arrives behind an analysis waits for that scan: about 10 s on one instance, 5 s on two. On a shared warehouse that wait lands on every domain's dashboards; on Marketing's own warehouse, only on Marketing's few.

## The reference design

An AWS ALB sends each domain's requests to its own service: 2 Go App Servers for Orders, 2 Generic Microservices for Marketing, AWS Lambda for Logistics. The clients' Timeout is 60,000 ms, since a month-end analysis takes longer than the default 5 s. Each domain has its own platform:
- an Apache Kafka Stream (6 partitions), to which its service publishes each batch;
- Kafka Connect with a concurrency of 8, which consumes the Stream and loads each batch;
- a Snowflake warehouse with 1 instance, which the connector loads and the service queries.

Nothing is shared but the load balancer.

It costs about $5,369 per month: $4,380 for the three Snowflake warehouses, $459 for the three Kafka Streams, $210 for the three connectors, $140 each for the Orders and Marketing services, $25 for the ALB and $15 for Lambda.

On "A normal day" the p95 is about 698 ms, with no errors. The Orders and Logistics warehouses are each about 69% busy, Marketing's about 5%. Each large domain's connector is about 40% busy; at its default concurrency of 4 it would be about 80% busy and the p95 would rise to about 1.1 s, which is why it has 8.

"A warehouse is down for 30 s" kills the first warehouse in the file, Orders', from 30 s to 60 s, in a run of 120 s. Orders' dashboard queries fail while it is down: about 5.88% of the requests, under the 10% limit. Logistics and Marketing don't notice. Orders' loads wait in its Stream and go in once the warehouse is back, so nothing is lost; the p95 over the whole test is about 16.9 s, under the 60 s this test allows.

"Month-end: Marketing analyses a year of campaigns" sends about 3 analyses a minute to Marketing's warehouse for 180 s. That warehouse is about 40% busy, and Marketing's few dashboard queries wait behind the scans, but they are under 2% of the requests. The Orders and Logistics warehouses never see an analysis: the p95 stays at about 726 ms, with no errors.

For the cost challenge, the search found a design that passes every test for about $2,555 (48% of the reference). The challenge is to reach 50% of the reference's cost: in a mesh, each domain chooses its own products.

## Why the first try breaks

A common first try is the central platform the company has: all three services publish to one Kafka Stream (12 partitions), one Kafka Connect (3 instances) loads one Snowflake warehouse with 2 instances, and all three services query it. It costs about $3,603 and passes "A normal day" with a p95 of about 645 ms; the warehouse is about 69% busy.

"A warehouse is down for 30 s" takes the only warehouse. Every domain's dashboard queries fail for 30 s: about 12.4% of the requests, against the 10% limit. The loads survive in the Stream, but the whole company was blind for the outage.

"Month-end: Marketing analyses a year of campaigns" sends the analyses to the shared warehouse. Each 10 GB scan holds up the dashboards of all three domains, the warehouse is about 95% busy, the loads back up behind the queries, and the p95 reaches about 34.5 s, against 2 s. Marketing's work stalls Orders and Logistics.

A bigger shared warehouse doesn't fix both. With 3 instances ($5,063, about the reference's price) month-end still reaches a p95 of about 3.5 s; with 4 ($6,523) about 2.1 s, and the outage still fails about 12.4% of the requests either way, because there is still one warehouse.

Spare shared warehouses survive the outage but not month-end. Three Snowflake warehouses of 1 instance, each wired to all three services ($5,063), fail only about 0.31% of the requests in the outage, because the dashboards move to the other two. At month-end the analyses spread over all three, and every domain's dashboards wait behind them: a p95 of about 35.2 s. Two shared warehouses of 2 instances ($6,523) do the same, with a p95 of about 3.9 s at month-end.

The point is this: a shared platform shares its bad days. Spare capacity can absorb an outage, but it spreads one domain's heavy work over everyone. Giving each domain its own stream, connector and warehouse keeps both kinds of trouble inside the domain that caused or suffered it, and lets each domain size its own platform for its own load.

## What the simulator leaves out

A data mesh is mostly an organisational choice: domains own their data products, publish them with contracts, and a self-serve platform team provides the tooling. None of that is simulated; only the isolation of the infrastructure is. Real domains also read each other's data products (Logistics joining Orders, for example), which couples them again; there are no cross-domain queries here. A real shared warehouse could isolate workloads with separate virtual warehouses or resource queues over the same storage, which is close to what each domain's warehouse does here. Snowflake's multi-cluster warehouses, which add clusters under load, aren't modelled. The retry wait (1 s doubling to 32 s) is the simulator's. Kafka Connect's price is a teaching figure.

## Things to try

- Wire the three services to one warehouse in the reference and run month-end. Whose dashboards slow down?
- Build the pool of three shared warehouses and run both hidden tests. Which one passes, and why?
- Put Marketing's warehouse first in the file and run the outage. How many requests fail now?
