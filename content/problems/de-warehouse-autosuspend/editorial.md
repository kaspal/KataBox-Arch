# Editorial

## Where the load goes

Start with the scan demand. In a regular wave, 6 queries arrive a second, each scanning 0.2 GB, and the Result cache answers the half that repeat a recent query: 6 × 0.2 × 0.5 = 0.6 GB/s. One instance scans 1 GB/s, so one instance keeps up. At month-end the wave brings 3.5 times as much, 2.1 GB/s: more than two instances can scan, so the queue grows for the whole wave. Three instances, 3 GB/s, keep up with room to spare.

That decides the size, whatever the product: three instances. Now the bill. A wave lasts 30 s, and the next one comes 15 minutes later. A warehouse that runs all the time pays for 30 minutes to work for one. A warehouse that suspends pays for the wave, plus its Auto-suspend delay after it.

- Three Redshift nodes, always on: 3 × $396 = $1,188 a month.
- Three ClickHouse nodes, always on: 3 × $250 = $750 a month.
- Three Snowflake instances, awake only during the waves and the minute after each: about 10% of the time, so about $443 of the $4,380 they would cost always on.

The cheapest price per hour is not the cheapest bill. Snowflake's hour is the dearest of the three, but it pays for about a tenth of the hours.

## The reference design

A Client (6 requests/s) calls 2 Go App Servers, wired with Query to a Snowflake Data Warehouse with 3 instances. Every warehouse setting stays at its default, including Auto-suspend after at 60 s; only the instance count changes, from 1 to 3, for month-end. It costs about $583 per month: $443 for the warehouse and $140 for the App Servers.

"A regular morning: two waves of dashboard loads" runs with a p95 of about 508 ms and no errors. "Month-end close: 3.5 times the queries in every wave" brings 2.1 GB/s to 3 GB/s of scan rate, and the p95 is about 584 ms, with no errors. The bill is the same about $583 in both: the month-end waves last as long, and the warehouse sleeps just as long between them.

Why 3 instances and not 4? With 2, month-end fails (below). With 4, both tests pass for about $730: within the budget, but 3 already scan month-end at about 70% of their rate.

Why keep Auto-suspend at 60 s? Each extra minute awake after a wave is billed at the full price of every instance. With 300 s, the same design costs about $1,751; with 600 s, about $3,211; with 3,600 s it never suspends during the half hour and costs about $4,520. Shorter than 60 s looks cheaper in the simulator, but Snowflake bills at least a minute every time it resumes, as the statement says.

There is no cost challenge for this problem: the cheapest design the search found that passes every test costs 88% of the reference, not under the 80% a challenge needs.

## Why the first try breaks

A common first try picks the warehouse with the lowest monthly price that keeps up with a regular morning: one Amazon Redshift node, always on, so the dashboard never waits for a warehouse to wake. It costs about $536 a month and passes "A regular morning: two waves of dashboard loads" with a p95 of about 1,079 ms.

"Month-end close: 3.5 times the queries in every wave" breaks it. The wave brings 2.1 GB/s to a node that scans 1 GB/s, so every second of the wave adds about 1.1 GB to the backlog, and the queries behind it wait longer and longer. Most of them pass the dashboard's 5 s timeout: in the run measured, about 72% of the month-end queries failed, with a p95 of about 4,957 ms (a Dropped Requests verdict).

Making the always-on warehouse big enough doesn't fit the budget. Three Redshift nodes pass month-end (p95 about 584 ms) but cost about $1,328 a month; three ClickHouse nodes pass too, for about $890. Both pay for every quiet minute between the waves. Two ClickHouse nodes cost about $640 but fail month-end with a p95 of about 3.8 s; two Snowflake instances fail it the same way, for about $435.

## What the simulator leaves out

A suspended Snowflake warehouse wakes for free and at once here. In reality resuming takes a second or two, the first queries find the warehouse's local cache empty, and every resume bills at least 60 s. The Result cache is a share of repeat queries the traffic declares; in Snowflake it lives outside the warehouse and answers repeats even while the warehouse sleeps. The monthly bill repeats the test's half hour all month, nights and weekends included; a real warehouse that suspends saves even more at night, and an always-on one doesn't. Redshift also has a serverless option, billed per second like Snowflake, and ClickHouse Cloud can idle too; the registry prices only the products the statement names. Prices are the registry's teaching figures, not quotes.

## Things to try

- Set Auto-suspend after on the reference to 600 s and compare the bill.
- Give the reference 2 instances and run the hidden test: watch the queue grow during each month-end wave.
- Swap the reference's warehouse for ClickHouse with 3 instances: same latency, about $890 a month.
