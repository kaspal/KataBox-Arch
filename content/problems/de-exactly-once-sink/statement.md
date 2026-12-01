# Exactly-Once Streaming Sink

## The product

You run the driver earnings pipeline of a ride-hailing company. When a trip ends, the trip service writes a "trip finished" event to a Kafka stream. A stream processor (Apache Flink) works out the driver's earnings for the trip (fare, fees, tip, bonus) and writes them to two places:

- the **driver balances** table in PostgreSQL: the running total each driver sees in the app, and the amount the weekly payout sends to their bank. The processor adds the trip's earnings to the driver's balance;
- the **earnings ledger**, an Apache Iceberg table in the lake, partitioned by day: one row per trip, read by finance and by the tax reports.

The processor is restarted from time to time: a crash, a deploy, a node lost. Every restart goes back to the last checkpoint and processes the trips since then again. Finance's rule is that a trip counts exactly once, in both places: a trip added twice to a balance is money paid to a driver that the company never earned, and the balance no longer matches the ledger.

The ledger team has already made the ledger safe: its writes are keyed by trip id. Your job is the whole pipeline.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 200 finished trips/s |
| p95 time from trip end to both writes | 30 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost trips | none |
| Trips counted twice (in any sink) | none |
| Budget | $2,000 per month |

## The traffic

- **Record a finished trip** (100%). The event may pass a load balancer, reaches your App Servers, goes into a Stream and is processed by a Stream Processor, which writes the SQL Database (the balance) and then the Lakehouse Table (the ledger). It is measured until both writes are done. There are 2,000,000 drivers.

How the cards behave here:

- The processor does no windowing (keep **Window** at `none`). A processor slot waits for both of its writes, about 60 ms per trip in all, so a slot handles about 15 trips a second. The processor needs enough slots (**Concurrency per instance** × **Instances**), and a Stream hands out one event per partition at a time, so its **Partitions** cap the slots that can work. A Stream Processor instance has 4 slots; more are billed as a bigger machine, in proportion.
- A Stream Processor saves its progress at every **Checkpoint interval** (60 s by default). When it is killed, it restarts from its last checkpoint and processes every trip since then again, and their results reach its sinks a second time. A record is safe only if **every** data store the processor writes has **Idempotent writes (dedup)** on: for the balance, the update is applied together with the trip id it came from, and a trip id already applied changes nothing.
- When a consumer dies, the Stream waits for its **Session timeout** (45 s by default) before it hands that consumer's partitions to someone else. Trips on those partitions wait until then.
- The ledger's settings (Partitioning `day`, Stored data 2 TB, dedup on) are already decided.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **The earnings processor crashes** and **Friday night: twice the trips, and the processor crashes twice**. Your design has to pass all three.
