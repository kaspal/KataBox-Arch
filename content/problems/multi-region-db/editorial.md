# Editorial

## Where the load goes

At 3,000 requests/s, about 2,700 are lookups and 300 are writes. DNS spreads them over three Regions, about 1,000 a second each. A PostgreSQL member answers about 20,000 queries a second, so one member per Region has plenty of room. Capacity is not the problem.

The problem is where the copies of an order live, and when a commit counts as done:

- **Reads** are fast when every Region has its own member: an App Server reads in its own Region in about 10 ms.
- **Writes** all go to the primary. From another Region that is 70 ms each way.
- **Durability.** By default a commit is confirmed before any other Region has it. If the primary's Region goes dark, the orders it confirmed in its last 50 ms exist nowhere else.

This is where the problem differs from Survive a Region Outage: there, a few lost writes after a failover were acceptable. Here a confirmed order must survive.

## The reference design

Route 53 DNS spreads shoppers over three Regions: us-east, eu-west and ap-south. Each has an AWS ALB, a Go App Server, the Orders API, with the default 2 instances, and a PostgreSQL member. The primary is in us-east; the members in eu-west and ap-south are replicas wired to it with Replicate edges, and each App Server reads its own Region's member. This costs about $1,307 per month, of which DNS is about $32.

The one prop that changed is **`sync`: `quorum`** (default `none`), on all three members, so that whichever member is primary waits for a majority. With three members, a majority is the primary plus one replica. A commit is confirmed only after the nearest replica, in another Region, has it: a round trip of about 140 ms.

That round trip is the price, and it shows in the p95. A write from us-east takes about 150 ms. A write from eu-west or ap-south first crosses to the primary and back, then waits for the quorum: about 290 ms. Those writes are about 6.7% of all requests, more than 5%, so the p95 is one of them: about 292 ms, inside 450 ms. Lookups stay local, near 10 ms.

"The primary's Region goes dark" loses us-east at 30 seconds, for good, in a 120-second run. It allows 6% errors and a p95 of 1 s, and no confirmed order may be lost. Requests sent to us-east fail until health checks notice, and writes fail until a replica is promoted after PostgreSQL's default failover time of 30 seconds. About 3% of requests fail, and none of the confirmed orders is lost: each one was already in another Region before it was confirmed. The new primary still has a partner for its quorum, the third Region, so commits go on.

"A replica's Region goes dark" loses eu-west instead. The primary still has ap-south for its quorum, so commits never stop, and only the requests sent to eu-west before health checks notice fail: about 0.6%.

## Why the first try breaks

A common first try keeps the App Servers in three Regions but the database in one: a PostgreSQL primary and a standby, both in us-east. Every lookup from eu-west and ap-south crosses to us-east and back, holding an App Server slot for about 150 ms, so those App Servers need 4 instances each. It costs about $1,467 per month and passes "Normal day" with a p95 near 168 ms.

When us-east goes dark the database goes with it, primary and standby together. Nothing can be promoted, and from 30 seconds on every request fails: about 75% errors in all, and 17 confirmed orders are lost.

The second try is the one from Survive a Region Outage: a member in every Region, with replication left at its default. It costs the same $1,307 as the reference, its p95 is lower, about 155 ms, and it errs about 3% when us-east goes dark, inside the limit. But 14 confirmed orders are lost: the commits of the old primary's last 50 ms, which no replica had. Failover restores availability; it doesn't bring back data that was never copied.

A quorum needs three Regions. With only two, the primary and one replica, the quorum is that one replica. When either Region goes dark, the survivor has no one to wait for, and every commit stalls until its caller gives up, holding App Server slots meanwhile: about 46% errors when the primary's Region is lost and about 65% when the replica's is.

## The trade-offs

- **Write latency for durability.** Every confirmed order costs a cross-Region round trip. That is why the p95 target here is 450 ms and not 100 ms.
- **Consensus databases.** CockroachDB and Spanner build this in: each write waits for a majority of their replicas. The simulator models it as 70 ms more per write when the cluster spans Regions, but it counts a commit as safe only when the card's `sync` makes it wait for a majority. Three CockroachDB nodes with `sync = quorum` pass every test, at about $1,946 per month, just under the budget, with a p95 near 342 ms.
- **Where the primary is.** Writes from the primary's own Region are fast. If most orders come from one Region, put the primary there.

## What the simulator leaves out

The simulator doesn't let writes go to a local leader in each Region (multi-primary, or a database that places each row's leader near its users), and it doesn't bill data sent between Regions. DNS answers aren't cached when it routes.

## Things to try

- Set `sync` back to `none` on all three members and run "The primary's Region goes dark". Count the lost orders.
- Delete ap-south and run both hidden tests.
- Move the primary to eu-west and look at the p95 on "Normal day".
