# Late Events in Hourly Billing

## The product

You run billing for an API platform that charges customers per call. Every API call your gateways serve is metered: the metering service publishes a usage event to a Stream (Kafka), and a Stream Processor (Apache Flink) adds the events up per customer in hourly windows, by the time each call happened. Each closed hour becomes an invoice line in an SQL Database, and the customer's usage page and spend alerts read from there.

Billing has two rules. An hour's usage should be on the invoice soon after the hour ends, so customers see their spend and their alerts fire. And every call must be billed: a call left out of its hour is money the company never collects, and a customer who finds a gap stops trusting the invoice.

The usage events themselves arrive almost at once. Your own pipeline is another matter. When a Flink node fails, the job stops until it has restarted on a new node, and that can take an hour. Meanwhile the events wait in the Stream, and when the job is back, they are processed long after their hour has ended.

**Scaled time.** The simulator runs minutes, not hours, so time is scaled down 120 times: 1 simulated second stands for 2 real minutes. An hourly window is 30 simulated seconds, and an hour-long outage is 30 seconds. The event rate is per simulated second. Every number below is in simulated time unless it says otherwise.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 2,000 usage events/s |
| p95 time from a call to its invoice line | 50 s or less (100 real minutes) |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Late events (left out of their hour) | 0.1% or less of the windowed events |
| Lost events | none |
| Budget | $1,100 per month |

## The traffic

- **Meter an API call** (100%). The request may pass a load balancer and reaches the metering service (your App Servers), which publishes the usage event to the Stream. The Stream Processor consumes it and adds it to its hourly window. Events reach the Stream about 0.1 s after the call (1 s at p99).

There are about 200,000 customer meters.

## How the windows work

- **Window.** Set the Stream Processor's Window to Tumbling with a Window length of 30 s (one real hour): each event counts in the hour its call happened in.
- **When an invoice line leaves.** A window closes at its end plus the Watermark delay, and then its totals go out. The time to an invoice line is measured for each event from the call to the moment its window's result leaves the processor, so even an event that arrives at once waits for the rest of its hour.
- **Late events.** An event that reaches the processor after its window has closed updates that window if it is within the Allowed lateness (the update goes out at once). Past the Allowed lateness, it is a late event: counted as late and left out of the invoice.
- **Slots.** A Stream hands each partition to one processor slot (Instances × Concurrency per instance) at a time, so the Stream's Partitions cap how many slots can work.

The simulator doesn't send the processor's writes to the SQL Database (one row per customer per hour); wire the Stream Processor to it anyway, as your real pipeline would.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **A processor node fails and the billing job is back an hour later**. Your design has to pass both.
