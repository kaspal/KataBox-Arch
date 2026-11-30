# Data Mesh Across Domains

## The product

Your company has three business domains, and each one owns its data: Orders, Logistics and Marketing. Each domain loads its own events (orders placed, parcels scanned, campaign clicks) and runs its own dashboards on them. Today all three share one central data platform: one Stream, one loader, one Data Warehouse, run by a central team that has become everyone's bottleneck.

The company is moving to a data mesh: each domain runs its data as a product, on infrastructure it owns. You design the platform. Two things from last quarter should not happen again: when the central warehouse went down for maintenance, every dashboard in the company stopped; and at month-end, when Marketing's analysts ran their year-long campaign analyses, the Orders and Logistics dashboards crawled for an hour.

Orders and Logistics are large domains. Marketing is small, except at month-end.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 32 requests/s: Orders and Logistics each load about 7.7 batches and run about 7.7 dashboard queries a second; Marketing about 0.56 of each |
| p95 latency (dashboard queries, and loads to completion) | 2,000 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| While a warehouse is down for 30 s | errors up to 10% of the test's requests, availability 90% or more, p95 up to 60 s |
| Lost loads | 0 |
| Budget | $7,000 per month |

## The traffic

Each domain's requests go through its own service. The request may pass a load balancer and reaches:
- **Orders**: the Orders service, App Server cards;
- **Logistics**: the Logistics service, Serverless cards;
- **Marketing**: the Marketing service, Microservice cards.

For each domain:
- **Load a batch of events** (Orders and Logistics 24.1% each, Marketing 1.75%). The service publishes the batch to a Stream and answers. A consumer on the Stream (a Data Connector such as Kafka Connect) loads it into a Data Warehouse. This latency is measured to completion: from the moment the batch is sent until it is in the warehouse. There are 1,000,000 batch keys, about equally likely.
- **Run a dashboard query** (Orders and Logistics 24.1% each, Marketing 1.75%). The service runs a query on a Data Warehouse that scans about 0.05 GB.
- **Marketing: run a month-end analysis over a year of campaigns** (0.05%, and none on a normal day). The Marketing service runs a query that scans about 10 GB.

The Data Warehouse is Snowflake. A load takes about 300 ms at the median. A query spends about 300 ms before it reads any data, plus its scan: an instance scans 1 GB/s in all, shared among the queries running on it, so a query also waits for the scans ahead of it. A month-end analysis alone keeps an instance's scanning busy for about 10 s. An instance runs 8 queries or loads at once; keep **Concurrency per instance at 8** and add instances for more. Snowflake bills an instance for every second it is busy, plus its Auto-suspend time, so a warehouse in use all day costs the full month ($1,460 per instance).

A Stream hands out one record per partition at a time, and a connector slot holds a batch until it is loaded. When a warehouse is down, a load fails at once; the connector tries again later (1 s, then 2, 4, up to 32 s between tries), and the Stream keeps the batch until it is in. A dashboard query on a warehouse that is down fails.

The clients wait up to 60 s for an answer (their Timeout is 60,000 ms), because a month-end analysis takes a while.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak, with no month-end analysis.

Two more tests are hidden, and you see only their names: **A warehouse is down for 30 s** (120 s long; the first Data Warehouse card in your design goes down at 30 s) and **Month-end: Marketing analyses a year of campaigns** (180 s long). Your design has to pass all three.
