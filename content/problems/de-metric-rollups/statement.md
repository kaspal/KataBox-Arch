# Metric Rollups (Downsampling)

## The product

You run the monitoring for 10,000 servers. On each server an agent collects CPU, memory, disk and request metrics and pushes them as one batch every 10 seconds. The raw points go into a time-series database, Grafana Mimir, where the on-call engineers and alert rules can see every point.

Engineers also look at dashboards. Most panels show the last 6 hours, but capacity planning and SLO reports use panels that cover the last 30 days, and nobody needs a point every 10 seconds on a 30-day chart: one value per minute is plenty.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,100 requests/s |
| p95 latency | 500 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost batches | 0 |
| Budget | $1,400 per month |

## The traffic

- **A host agent pushes a batch of points** (90%). The agents' Client may pass a load balancer and reaches your App Server. The App Server either writes the batch to the Time-Series Database itself, or publishes it to a Stream. In the second case a Stream Processor takes it, writes the raw points to the Time-Series Database and, when it is wired to one, adds the batch to its minute's rollup row in a SQL Database or a NoSQL Store. A push is measured to completion: until the points (and the rollup) are written.
- **Load a 6-hour dashboard panel** (9%). The App Server reads the panel's series from the Time-Series Database or from the rollups table.
- **Load a 30-day dashboard panel** (1%). The same, over 30 days.

A Time-Series Database read takes 1 ms plus 2 ms for every hour of data it covers: about 13 ms for a 6-hour panel and about 1.4 s for a 30-day one, with a slow tail. Each instance runs 64 reads or writes at once; the others wait in line. A read from a rollups table takes the store's usual time: it reads one row per minute, already added up. A Stream hands out one batch per partition at a time, and a Stream Processor holds a slot (Instances × Concurrency per instance) while it writes a batch. A dashboard waits up to 5 s for a panel.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Capacity review: everyone opens the 30-day dashboards**. Your design has to pass both.
