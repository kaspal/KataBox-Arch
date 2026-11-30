# Slowly Changing Dimensions

## The product

You run the data warehouse of a subscription retailer with 5 million customers. Customers change: they move, upgrade their plan, switch to another sales region. The warehouse keeps the customer dimension with its history (a "type 2" slowly changing dimension): each change closes the customer's current version and opens a new one, with the time it became valid. Every order is then counted under the version that was current when it was placed, so last month's revenue by region doesn't move when a customer moves today.

Today a job reloads the whole customers table into the warehouse every night. The dimension is up to a day old, and a customer who changed twice in a day shows only the last change. The new pipeline must capture every change as it is committed. The Customer API writes to PostgreSQL; PostgreSQL publishes each committed change (change data capture) to a Kafka stream; a stream processor (Apache Flink) merges each change into the dimension in Amazon Redshift.

Two rules come from the analysts. A change must be in the dimension within 30 s, because the support and fraud dashboards read it. And each change must open exactly one version: a change merged twice leaves the customer with two "current" versions, and every order of that customer is then counted twice.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 20 customer changes/s |
| p95 time from commit to the dimension | 30 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost changes | none |
| Changes merged twice | none |
| Budget | $4,400 per month |

## The traffic

- **Change a customer** (100%). The edit may pass a load balancer, reaches your App Servers and is written to the SQL Database. The edit's answer leaves at the commit; then the database publishes the change on its CDC edge (a Publish edge from the database to a Stream), a Stream Processor merges it, and it is measured until it is in the Data Warehouse. Changes to one customer keep their order. There are 5,000,000 customers.

How the cards behave here:

- **Window** `none` merges each change on its own as it arrives. With `tumbling`, the processor collects changes for a **Window length** and merges them all together when the window closes, plus the **Watermark delay** (5 s by default): a batch.
- A merge into an Amazon Redshift node takes about 300 ms, and each node takes 8 at a time (the defaults). A processor slot waits for its merge to finish, so the processor needs as many slots (**Concurrency per instance** × **Instances**) as merges in flight, and a Stream hands out one change per partition at a time, so its **Partitions** cap the slots that can work. A Stream Processor instance has 4 slots; more are billed as a bigger machine, in proportion.
- A Stream Processor saves its progress at every **Checkpoint interval** (60 s by default). When it crashes, it restarts from its last checkpoint and merges every change since then again, unless the warehouse has **Idempotent writes (dedup)** on: a merge keyed by the change's position in the database log, so merging the same change again changes nothing.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **Sales imports a CRM list: 5 times the changes for 30 s** and **The merge job crashes and restarts**. Your design has to pass all three.
