# Metrics Collector

## The product

You run the metrics platform for an engineering team of a few hundred people. An agent on each of 9,500 servers collects CPU, memory, request counts and error counts, and every 5 seconds it pushes a batch of samples to your collector. The collector stores them in a Time-Series Database. Dashboards and alert rules read them back all day. If samples go missing, an alert can stay silent during a real incident, so the platform must not drop them.

Every few months the same accident happens. A team ships a change that puts a user id, a request id or a full URL into a metric label. Each new value is a new series, and the number of series jumps tenfold within seconds. The team notices on a dashboard and rolls the change back, usually within about 20 seconds in this problem's scaled time.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 2,000 requests/s |
| p95 latency | 2 s or less, from the push to the database |
| Error rate | 0.1% or less |
| Lost samples | none |
| Availability | 99.9% or more |
| Budget | $1,300 per month |

## The traffic

- **An agent pushes a batch of samples** (95%, about 1,900 a second). The batch enters at an App Server, the collector gateway. From there it can go through an optional stream to a worker, and it ends as one write to a Time-Series Database. Without a stream, the gateway makes the write itself, and the agent waits for it. Latency is the time from the push to its write in the database (completion). The batches cover 1,500,000 active series.
- **A dashboard or alert rule reads a series** (5%, about 100 a second). An App Server reads 6 hours of one series from the Time-Series Database.

Keep the **series limit** at its default of 1,000,000 per instance on every Time-Series Database card: that is the node size your team runs. The series are spread evenly over the instances. Above the limit a node writes four times slower, and above twice the limit it refuses the writes. A refused push is an error, and an agent drops a batch it couldn't deliver.

There are no outside services in this problem.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal day**: the traffic above, at peak.
- **Every agent restarts and flushes its buffer**: from 20 s in, for 10 s, the pushes arrive 3 times as fast.

One more test is hidden, and you see only its name: **A deploy adds a label with a user id**. During that one, samples may arrive late: a p95 of up to 60 s is allowed. No push may fail, and no sample may be lost. Your design has to pass all three.
