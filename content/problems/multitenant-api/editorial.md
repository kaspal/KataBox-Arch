# Editorial

## Where the load goes

At peak the API takes about 1,920 calls a second from 300 tenants, about 6 a second per tenant, plus 60 exports and 20 calls from the large tenant's sync script. The work is small: a call holds an App Server slot for its own few milliseconds and a database query. Exports are different. Each one holds its slot for the 400 ms the report engine needs, so 60 exports a second keep about 24 slots busy: a large share for 3% of the requests.

On a normal day three Node.js instances, 192 slots, are about 35% busy. The danger isn't the normal day. It is that every tenant draws from the same 192 slots, so whoever takes more leaves less for the rest: a tenant sending far more than its plan, or a feature whose requests suddenly hold their slots ten times longer.

## The reference design

A Load Balancer (AWS ALB) sends the traffic to a Rate Limiter (Redis token bucket) with limit_rps 50 and burst 100, the plan's numbers. Its buckets are kept per API key, so each tenant has its own allowance: one tenant spending all of it doesn't touch anyone else's. Behind it, three Node.js App Server instances with the bulkhead on call PostgreSQL and the report engine (a microservice with 2 instances and a 400 ms service time). The design costs about $665 per month: the database $260, the App Servers $210, the report engine $140, the limiter $30 and the Load Balancer $25. The p95 is about 49 ms.

"One tenant's sync script runs wild" multiplies the sync script's calls by 400: about 8,000 calls a second from one API key. The limiter lets 50 a second through, the plan, and answers the rest with a 429, which the contract allows. Nothing behind it notices: the App Servers stay about 35% busy, and the p95 stays about 49 ms with no errors.

"The report engine slows down" adds 3 seconds to every export from 20 seconds in, for 30 seconds, in a 90-second run. Because exports may fail while the engine is in trouble, it allows 1.5% errors. Each export now holds a slot for about 3.4 s, and 60 a second would need about 204 slots, more than the 192 there are. The bulkhead stops that. It splits the App Server's slots evenly over its two dependencies: 96 for the database and 96 for the report engine. When the engine's 96 are all waiting, the next export fails at once instead of waiting for a slot. Database calls keep their own 96 slots. About 0.53% of the requests fail, all of them exports, and the p95 stays about 48 ms.

The limit and the bulkhead guard different things, and you need both. With the limiter alone, the slow engine fails 9.1% of the requests. With the bulkhead alone, the runaway script fails 14.1% of them, because its calls go to the same database as everybody else's, so they share the same pool.

## Why the first try breaks

A common first try is the same Load Balancer, App Servers, database and report engine, with no limiter and no bulkhead. It costs about $635 per month and passes "Normal day" with a p95 of about 48 ms.

When the sync script runs wild, its 8,000 calls a second land on the same 192 slots as everyone else's. The App Servers are 100% busy, their queues fill and they drop requests: 14.1% of all requests fail, most of them from the 299 tenants who did nothing wrong, and the p95 reaches about 221 ms.

When the report engine slows down, exports hold their slots for over 3 seconds each and fill all 192 of them. Calls that never touch the engine wait behind them and are dropped: 9.1% of the requests fail and the p95 reaches about 1,396 ms. Every tenant's API is down because of one feature that only 3% of the requests use.

The lesson: sharing is what makes multi-tenancy cheap, so the shared capacity needs rules. A limit per tenant decides how much of it each tenant may take, and a bulkhead decides how much of it each dependency may hold.

## What the simulator leaves out

Real plans differ: a large tenant often pays for a higher limit than a small one. Here one limit applies to every key. Real limiters also tell the client when to retry (a Retry-After header), and well-behaved clients slow down; here the runaway script never does.

## Things to try

- Lower the limit to 5 calls a second and run "Normal day". The average tenant sends about 6, so legitimate calls now get 429s, and those count as errors.
- Turn off the bulkhead and set the App Server's call timeout to 1,500 ms instead. A slow export now gives up after 1.5 s, so every export fails while the engine is slow (about 1.0% of the requests), and on a normal day the slowest exports time out too. The bulkhead keeps the engine serving what it can.
- Remove the Rate Limiter and add App Server instances until "One tenant's sync script runs wild" passes. Compare the cost with the $30 limiter.
