# Privacy-Safe Aggregates

## The product

A scooter-sharing company runs in 150 European cities. While a ride is on, each scooter sends an event every 30 seconds: the scooter, the rider's account, a GPS position and the battery level. At the afternoon peak about 30,000 rides are on at once, about 1,000 events a second.

The company belongs to a group based in the United States. The group's analysts watch a KPI dashboard for every business it owns: rides, minutes and revenue per city and hour. The group keeps those KPIs in one Data Warehouse in its US cloud account, and its auditors require that they stay there.

The events are personal data: a GPS trail tied to a rider's account. **The raw events must be stored only in EU Regions.** The company's privacy team has cleared the hourly KPIs (counts and sums per city and hour, with no rider in them) to be sent to the US.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 requests/s: 998 ride events and 2 dashboard loads |
| p95 latency (a ride event: from send until it is in the lake) | 2 s or less |
| Hourly KPIs | the rollup job finishes within 300 s of its start |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Events lost | none |
| Raw events stored outside the EU, or KPIs stored outside the US | never (0 residency violations) |
| Budget | $6,800 per month |

## The traffic

- **A scooter sends a ride event** (99.8%). The request may pass a load balancer and reaches your collectors (App Servers), which publish the event (about 1 KB) to a Stream and answer. A Stream Processor consumes it, matches the GPS position to a city zone, and writes the event to a Lakehouse Table, the raw rides lake. An event's latency runs until it is in the lake.
- **A group analyst opens the KPI dashboard** (0.2%). The request reaches an App Server that queries the KPI Data Warehouse. Each load scans about 0.2 GB, and half repeat a recent query.
- **Roll up the last hour into city KPIs** (a job). Once an hour a Batch Compute job reads the last hour of events from the lake and writes the hourly KPIs to the warehouse. It splits into 150 tasks, one per city, 600 executor-seconds in all; the biggest cities take a few times longer than the median. Each task reads the lake, then writes its city's KPIs to the warehouse. In the tests the job starts 60 s in.

A Stream Processor slot holds an event until its write to the lake is done, about 60 ms. A Stream hands out one event per partition at a time, so the Stream needs at least as many partitions as there are busy slots. A Flink instance has 4 slots and costs $70 a month; Kafka partitions are not billed. A Batch Compute node has 4 executors and costs $175 a month.

## Regions and residency

Draw a Region frame for each cloud region you use, and give it a **Residency tag** in its inspector: `eu` for an EU region, `us` for the group's US region. A call from one Region to another takes about 70 ms each way.

The tests check where data is stored:

- Each time a Stream accepts a ride event, or a data store stores or serves one, outside a Region tagged `eu`, that is a residency violation.
- Each time a warehouse serves the KPI dashboard outside a Region tagged `us`, that is a violation too.
- The rollup job's output holds no rider, so it may cross.

A card in no Region at all counts as outside. App Servers, Stream Processors and Batch Compute only pass data on and are not checked here; a real privacy rule often covers where data is processed too, so keep the processing of raw events in the EU as well.

## The tests

One test is visible. You can run it as often as you like:

- **A regular afternoon, with the hourly rollup**: the traffic above, at peak, and one run of the rollup job.

One more test is hidden, and you see only its name: **Evening peak: twice the traffic for three minutes**. Your design has to pass both.
