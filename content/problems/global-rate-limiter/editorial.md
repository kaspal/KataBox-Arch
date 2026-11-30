# Editorial

## Where the load goes

At peak, 1,000 calls arrive a second: 600 from 20 ordinary customers (30 each), 390 from the largest customer, and 10 from the customer whose job will run away. Half of each arrives in us-east and half in eu-west. Every call that gets through costs one call to the map data provider, which allows 1,700 a second for the account.

The normal day uses 1,000 of those 1,700. The danger is the runaway job. In the hidden test it sends 300 times its usual rate, 3,000 calls a second, 1,500 in each Region. If the limiters let through only what its plan allows, 500 in total, the provider sees 990 + 500 = 1,490 calls a second, under 1,700. If they let through twice that, it sees about 1,990, and about 290 calls a second come back as 429s, for every customer.

Where the limiter sits is the other half of the problem. A Rate Limiter keeps its counts in its own store, so it only knows about the calls that pass through it:
- **One limiter for both Regions** counts every key exactly, but every call from Europe crosses to it and back: 70 ms each way, before the lookup even starts.
- **One limiter per Region** keeps calls local, but neither knows what the other has let through. If each allows a key the full 500, a key calling from both Regions gets 1,000.

The way out is to split the global limit: each Region's limiter allows a key its Region's share, so the shares add up to the plan. Traffic is even here, so each Region gets 250.

## The reference design

Each Region has its own path: the customers' Client card, a Rate Limiter (Redis token bucket) with a limit of 250 requests a second per key and On failure set to Open, and a Lookup API of 2 Go App Server instances that calls the provider. Nothing crosses between the Regions.

It costs about $340 per month: $140 for each Region's Lookup API and $30 for each limiter. A normal day has a p95 of about 76 ms and no errors.

"One customer's job runs away worldwide" multiplies the runaway job's calls by 300. Each limiter lets 250 a second of them through and turns the rest away, which counts as a success. The provider sees about 1,490 calls a second and never refuses one: the p95 is about 75 ms, with no errors.

"A limiter loses its counter store" kills the us-east limiter's store from 20 s to 50 s. With On failure set to Open, it lets every call through, unlimited, while the store is gone. Nobody notices: no errors, a p95 of about 75 ms. For those 30 s, a runaway job in us-east would not be limited; that is the price of keeping the API up, and the provider's own limit is still there behind it.

Props changed from their defaults:
- **Limit 250 requests a second per key** (default 1,000). Half of the 500 plan, because each Region sees half of every key's calls. It must also leave room for real customers: the largest sends about 195 a second in each Region. In tuning, 200 still passed, and 180 turned away some of its calls: about 2.8% errors on a normal day. On the high side, up to about 330 a second each still passed, because the provider had a little room left, but that hands the runaway job 660 a second, more than its plan.
- **On failure Open** (default Closed). A limiter that can't count should not become an outage. With Closed, the limiter turns every call in its Region away while its store is gone.
- **The Clients' rate 500 each** (default 1,000). The two Client cards split the peak by their rate, so equal rates put half the traffic in each Region.

## Why the first try breaks

The usual first try puts a Rate Limiter in each Region, to keep calls local, and gives each the plan's 500 a second, with the default On failure, Closed. It costs the same $340 and passes a normal day with the same p95 of about 76 ms.

It fails the visible test first: when the us-east limiter loses its store, it turns away every call in us-east for 30 s, about 24.8% of the run.

Fix that, and the hidden test still breaks it. The runaway job calls from both Regions, and each limiter lets 500 a second of it through: 1,000 in total, twice its plan. With everyone else's calls, the provider is asked for about 1,990 calls a second against its 1,700, and refuses the rest. The run ends at about 6.6% errors, most of them other customers' lookups. The limiters each did their job; together they allowed double.

The other first try, a single limiter in us-east for both Regions, counts correctly but fails a normal day: every call from Europe crosses the ocean to the limiter and back, and the p95 is about 335 ms against the 150 ms target.

The point is this: a limit that is global by contract has to be enforced as one number. Without a cross-Region call per request, that means giving each Region a share of it, sized to that Region's traffic. And a limiter must fail open: it protects the product, and it must never be the thing that takes it down.

## What the simulator leaves out

A fixed even split works here because every key's calls are split evenly. Real traffic isn't: a key whose calls all come from one Region gets only that Region's share. Real global limiters move the shares to where the traffic is, or let each Region sync its counts with the others every second or so, accepting a small overshoot between syncs. A real limiter also usually keeps a local fallback limit when its store is gone, instead of none at all. The simulator doesn't model syncing, moving shares or the fallback: a limiter card's counts are its own.

## Things to try

- Set both limits to 500 and run the hidden test. Then try 330 and 400, and watch the provider's refusals start.
- Set the limit to 180 and run a normal day. Which customer's calls are turned away?
- Wire Europe's customers to the us-east limiter and delete the eu-west one. Compare the p95 with the reference's.
