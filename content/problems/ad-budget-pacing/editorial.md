# Editorial

## Where the load goes

At 20,000 requests a second, about 19,200 are budget checks and about 800 are spend records. The checks must be fast: an ad server that waits on its budget misses the auction. The spend can wait a moment, but not long, because every second the budget runs behind is a second the campaign keeps bidding with money it has already spent.

The trap is the shape of the traffic. A campaign's budget is one number, so in a database it is one row. Every check reads it and every impression changes it. On a normal hour the busiest campaign gets about a tenth of the traffic. When a big brand launches at a Zipf of 1.6, its campaign gets close to half, all on the one shard that holds its row.

## The reference design

An AWS ALB spreads the exchanges' requests over 6 Go ad servers. A check reads the campaign's remaining budget from a Dragonfly Cache with a TTL of 86,400 s, one day, the life of a daily budget. A won impression is published to a Kafka stream at its defaults, and the ad server answers at once.

A Flink Stream Processor with 2 instances consumes the stream with tumbling windows of 1 s. Each record's event time puts it in a window; the window's results go to the cache when it closes, 1 s after it ends (the watermark). That keeps the budget about 1 to 2 s behind the spending. An in-app impression that arrives after its window closed still updates it, for up to 60 s (the allowed lateness), so late phones still count.

The cache is Dragonfly rather than Redis because a window closes with all its writes at once. Redis is single-threaded: with a Redis Cache in the same design, about 13,534 of those writes were dropped on a normal hour and had to be retried from the stream, and a few checks failed behind them. Dragonfly's threads take the burst.

This costs about $762 per month: $420 for the ad servers, $153 for Kafka, $140 for Flink, $25 for the ALB and $24 for the cache. On a normal hour the p95 is about 23.2 ms and the p99 about 1.48 s. When the big brand launches, at twice the traffic for 20 s and a Zipf of 1.6, nothing changes: the p95 stays at about 23.2 ms and the ad servers rise from about 37% to 50% busy. The hot campaign is now just a popular key in a cache and a busy key in a window, and neither has a row to fight over.

"Phones come back online" sends 20 times the late in-app records. It allows a p95 of 10 s, since the spend records are now far more than 4% of the traffic, and judges the late spend. The allowed lateness of 60 s covers the phones' long tail, and the test passes with the p99 still at about 1.48 s.

The window settings sit between two limits, and each one is a hidden test:
- With no allowed lateness, the in-app records arrive after their window is closed and are left out: even a normal hour fails the 1% late spend limit.
- With an allowed lateness of 10 s, a normal hour passes, but "Phones come back online" fails it.
- Waiting for the phones instead, with a watermark of 30 s, puts the p99 at about 30.7 s. Windows of 60 s put it at about 48.3 s. The budget would run a minute behind.

For the cost challenge, a proof design costs $381, 50% of the reference. It drops the stream: 5 ad servers subtract each impression's price from the campaign's counter in a small Dragonfly Cache themselves, with no windows. That also keeps the budget out of SQL, and here it passes: a cache key takes the brand's launch easily, and with no windows nothing is ever late. What it gives up is the spend log. The counter lives only in the cache's memory, so a restart loses the day's spend, and billing and audits have nothing to replay; the simulator doesn't test either.

## Why the first try breaks

A common first try keeps the budgets in a SQL table sharded by campaign: Citus at its 4 shards. Each check reads the campaign's row, and each impression subtracts its price from that row before the ad server answers. 8 Go ad servers at a concurrency of 128 make sure the ad servers are not the limit. It costs about $845, and a normal hour passes: a p95 of about 29.9 ms, a p99 of about 41.1 ms, and the database about 35% busy.

When the big brand launches, about 7.7% of the requests fail. The database is only about 44% busy on average; the shard that holds the brand's row is full, and the other three have room. Doubling the shards to 8 doesn't help: it costs $1,105, over the budget, and still fails about 5.3% of the requests, because the hot row still lives on one shard.

The point: a single number that everybody reads and everybody changes is a hot row, and no amount of sharding splits one row. Keep it out of the request path. Read a copy from a cache, send the changes to a stream, and let one consumer add them up in short windows. Size the windows by how far behind the budget may run, and the allowed lateness by how late the slowest reports arrive.

## What the simulator leaves out

A real pacer writes one total per campaign per window; here every record of a window is written to the cache when the window closes, which is why the write burst matters. Row locks are not simulated: the hot row shows up as the one shard that holds it filling up. The budget's arithmetic, the overspend itself and the pacing curve over the day are not simulated; the p99 stands in for how far the budget runs behind. Exactly-once counting is not simulated either.

## Things to try

- Swap the Dragonfly Cache for Redis and look at the cache's dropped writes on a normal hour.
- Set the allowed lateness to 10 s and run "Phones come back online".
- In the first try, raise the shards to 16 and run the launch. Then look at the bill.
