# Editorial

## Where the load goes

A warehouse runs out of two different things, and embedded dashboards use them in an unusual mix.

**Slots.** Every query holds a slot while it runs, and a small tile is almost all overhead: 0.3 s + 0.03 GB ÷ 1 GB/s ≈ 0.33 s when it scans, 30 ms when the result cache answers it. On a normal day about 50 small tiles arrive a second: 15 scan (15 × 0.33 ≈ 5 slots) and 35 repeat (35 × 0.03 ≈ 1 slot). The largest merchant's tile takes about 0.6 s when it scans, half a second's worth of one slot. In all, about 6 or 7 slots are busy at once. Next year's three times as many merchants need about 18.

**Scan rate.** The instances share 1 GB a second each. A normal day brings 15 × 0.03 = 0.45 GB a second from the small tiles and 0.5 × 0.3 = 0.15 GB from the largest merchant: 0.6 GB a second. Three times the merchants bring about 1.5 GB a second. When the chain gives the dashboard to its store managers, its tiles go up six times: 0.45 + 0.9 ≈ 1.35 GB a second.

So the small merchants are a slot problem, and the large one is a scan problem. The result cache helps both: without it, every small tile would scan and hold its slot for 0.33 s, and three times the merchants would bring 4.5 GB a second.

## The reference design

The merchants' browsers reach an AWS ALB and 2 Go App Servers, which send every tile to one Snowflake Data Warehouse with 2 instances, Concurrency per instance 32 (64 slots) and the Result cache on (the default).

It costs about $3,085 a month: $2,920 for Snowflake ($1,460 per instance), $140 for the App Servers and $25 for the ALB. Concurrency costs nothing here: the price follows the instances.

"A normal day" has a p95 of about 349 ms, with about 10% of the slots busy. "Next year: three times as many merchants" has a p95 of about 452 ms with about 32% of the slots busy. "The largest merchant gives the dashboard to all its store managers" has a p95 of about 608 ms, which is the chain's own tiles: they are now about 10% of the traffic, and each one scans 0.3 GB. No test has errors.

Each prop earns its place:
- **Concurrency per instance 32.** With the default 8, two instances have 16 slots for about 18 busy queries; next year fails with 43.4% errors. Concurrency 16 passes too (about 64% of the slots busy); 32 leaves room.
- **2 instances.** One instance with Concurrency 32 has the slots but scans only 1 GB a second: next year fails with 71.3% errors and the chain's rollout with 42.4%.
- **Result cache on.** With it off, the same warehouse passes the normal day (p95 about 712 ms) but fails next year with 94.8% errors and the rollout with 91.2%: every repeated tile scans and holds its slot again.

Three instances at the default Concurrency also pass every test, but cost about $4,545, over the $4,200 budget: an instance is the expensive way to buy slots.

For the cost challenge, a proof design costs about $595, 19% of the reference: the same shape on 2 ClickHouse instances ($250 each) with Concurrency 32 and one App Server. In the simulator ClickHouse scans and queues like Snowflake, so the same sizing passes at a much lower price.

## Why the first try breaks

A common first try puts one Snowflake instance with its defaults behind the App Servers: 8 slots, 1 GB a second, result cache on. It costs about $1,625 and passes "A normal day" with a p95 of about 632 ms, but its slots are already about 87% busy: 6 or 7 queries running at once out of 8.

Next year's three times as many merchants need about 18 slots and 1.5 GB a second. The 8 slots fill, the line behind them fills, and the warehouse refuses the rest; the App Servers, waiting on it, are 99% busy. About 69.9% of the tiles fail, with a p95 near the 5 s timeout.

The chain's rollout brings 1.35 GB a second to an instance that scans 1. Every scan waits behind the chain's 0.3 GB scans, small merchants' tiles included, and 37.7% of the tiles fail.

The point is this: many small tenants on one warehouse is a slot problem, not a data problem. Count the queries running at once, let the result cache answer the repeats, buy slots with concurrency, and buy scan rate with instances only when the GB a second need it.

## What the simulator leaves out

Real Snowflake shares an instance's CPU and memory among its running queries: past a point, more concurrency makes each query slower, and Snowflake's multi-cluster warehouses add clusters when queries queue. Here Concurrency per instance only bounds the queries that hold a slot, so it is free; the shared scan rate is what slows them. The result cache is modelled by a fixed share of repeats; in real life it depends on the exact query text, the user's role and the table not having changed since, and a load every hour voids it, so the share drops right after each load. Tenants aren't separate here: every tile reaches the same warehouse, and filtering to one merchant's rows (or clustering the tables by merchant) is folded into each tile's 0.03 GB. Many platforms give their largest customers a warehouse of their own, for isolation and for billing them back; the simulator can't route one tenant apart from the others in this problem. The ClickHouse price is a teaching price, and the simulator treats its scans like Snowflake's.

## Things to try

- Set Concurrency per instance back to 8 and run next year's test. Then try 3 instances instead and compare the cost.
- Turn the Result cache off and run the normal day, then next year's test.
- Drop to 1 instance with Concurrency 32 and run the chain's rollout.
