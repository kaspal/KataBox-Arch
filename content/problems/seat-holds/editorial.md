# Editorial

## Where the load goes

At 4,000 requests a second, 2,800 are seat-map views, 1,000 are holds and 200 are purchases. The seat maps are the heavy part: each is a 64 KB read, and a database read that size takes about twice as long as a small one. When a stadium tour goes on sale, the traffic goes up 4 times for 30 seconds: 11,200 seat-map reads a second.

The holds are light but they race. 30% of them, 300 a second, are for 20 front-row seats: 15 a second for each seat. In "Everyone clicks the front row" holds go up 3 times, and 45 holds a second hit each of those seats. A read and a write to Redis take well under a millisecond each, but the App Server's round trips sit between them, so two holds often both read "free" before either writes.

A hold also has a lifetime. It must disappear on its own after 10 minutes if the fan doesn't pay, without anyone cleaning up. That is what an in-memory store with an expiry is for, and why holds never touch the database: the database only sees the purchases.

## The reference design

An AWS ALB sends fans to 6 Go App Servers. Holds live in a Redis Cache with a TTL of 600 s and "Conditional writes (check and set in one step)" on. Seat maps and orders live in PostgreSQL, wired with Replicate to a second PostgreSQL card that serves reads. This costs about $989 per month: $520 for the two PostgreSQL cards, $420 for the App Servers, $25 for the ALB and $24 for Redis.

Each choice answers one problem:
- **The hold is one atomic step.** With conditional writes, the hold is `SET seat:<id> <fan> NX EX 600`: Redis sets the key only if it doesn't exist, and gives it a 10-minute expiry in the same command. When two fans click the same seat, one gets it and the other is told it was just taken. No double holds, and no cleanup job: an unpaid hold expires by itself.
- **The TTL is the hold's length.** It is raised from the default 300 s to 600 s because the statement gives fans 10 minutes to pay.
- **The replica shares the seat maps.** Seat-map reads spread over the primary and the replica, so each takes about half. Purchases still go to the primary. A replica copies the primary about 50 ms late, so about 8% of seat-map reads on a normal hour miss the latest change. That is accepted: the map is a hint, and the hold decides.

On "A normal on-sale hour" the p95 is about 39.5 ms, with no errors, and each database is about 18–19% busy. "A stadium tour goes on sale" raises them to about 45–48% busy, with the same p95 and no errors. "Everyone clicks the front row" has a p95 of about 35.8 ms and no double holds.

Tuning showed both parts of the seat-map answer are needed:
- Without the replica, even 12 App Servers fail the tour: about 19.5% errors, because the one database drops reads.
- With the replica but 4 App Servers, the tour fails with about 3.7% errors: each request holds an App Server slot while it waits for its 64 KB read, and 4 servers run out of slots.

For the cost challenge, a proof design comes in at 77% of the reference's cost, under the 80% target. It keeps the same shape, the conditional writes and the replica, with 5 App Servers, a 0.5 GB Redis and Aurora PostgreSQL in place of PostgreSQL for both database cards.

## Why the first try breaks

A common first try is the same App Servers and Redis with a TTL of 600 s, but with conditional writes off and one PostgreSQL card. The hold reads the key, and if it is empty, writes it. It costs about $729 per month and passes "A normal on-sale hour" with a p95 of about 39.5 ms. The database is already about 37% busy.

"Everyone clicks the front row" breaks it. Its errors are 0, but 4,262 front-row seats are held twice in one minute: pairs of fans who both read "free" and both wrote "mine". The test allows none, because each of those is a fan charged for a seat someone else is also paying for.

"A stadium tour goes on sale" breaks it too. The one database can't serve 11,200 seat-map reads a second; the App Servers fill up waiting on it, and about 25.5% of the requests fail, with a p95 of about 349 ms.

The point is this: a hold is a temporary lock on a seat. Take it with one atomic command that also sets its expiry, in a store built for short-lived keys, and keep the database for what must last: the order.

## What the simulator leaves out

The hold's expiry is not simulated: the TTL decides when a real hold disappears, but no test waits 10 minutes. A single Redis node is a single point of failure for every hold on sale; real ticketing runs a replicated Redis, and some designs write the hold to the database as well. Purchases here don't check that the hold still belongs to the buyer at the moment of the write, and a payment provider is not part of the route. Waiting rooms that pace fans into the sale are left out.

## Things to try

- Turn off the conditional writes in the reference and run "Everyone clicks the front row". Count the double holds.
- Remove the replica from the reference and run "A stadium tour goes on sale". Then add App Servers and run it again.
- Lower the App Servers to 4 and run the tour with the replica in place. Watch which card fills up first.
