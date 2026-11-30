# Editorial

## Where the load goes
At 12,000 requests a second, about 10,200 are profile views, 960 are suggestion requests and 840 are follows. The profile views are the bulk, and they lean hard on a few famous members. The suggestions are few, but each one is a big question: about 3,660 follow relationships to look at.

What that question costs depends on the store:
- **SQL:** the self-join reads about 384 KB, so a suggestion takes the database about 5 × (1 + 384 / 64) = 35 ms at the median. At 960 a second that keeps about 34 of PostgreSQL's 100 connections busy.
- **Graph database:** Neo4j walks the 3,660 relationships at 500 per millisecond, plus 1 ms: about 8.3 ms. At 960 a second that is about 8 of its slots.

"Suggestions move to the home screen" multiplies the suggestion requests by 4, to 3,840 a second. In SQL that is about 134 connections' worth of work for 100 connections. In the graph database it is about 32 slots. "A celebrity joins" triples all traffic for 30 seconds, to 36,000 requests a second, and sharpens the popularity to a Zipf of 1.4: most profile views are for one or two people.

## The reference design
An AWS ALB sends members to 8 Go App Servers. Profiles and their follower counts are read through a Redis Cache (cache-aside) in front of a Neo4j Graph Database with 2 instances, which holds the members, their profiles and their follows. A follow is written to Neo4j, then the followed member's profile and new count are written into Redis (write-through). Suggestions go straight to Neo4j.

It costs about $977 per month: $560 for the App Servers, $368 for Neo4j, $25 for the ALB and $24 for Redis. Two props differ from their defaults:
- **Neo4j has 2 instances, not 1.** One instance runs 32 queries at once. The home-screen test needs about 32 slots for suggestions alone at the median, and more in its slower moments. With 1 instance, even with Redis in front, that test fails with about 11.4% errors.
- **8 App Servers, not 2.** Each App Server holds a slot while its call runs, and the celebrity test triples the traffic. 8 keep them under 40% busy there.

Redis keeps its default 2 GB, room for about a million 2 KB profiles: every famous member and many more.

On "A normal evening" the p95 is about 21.8 ms; the App Servers are about 20% busy, Redis about 12% and Neo4j about 21%. "Suggestions move to the home screen" raises Neo4j to about 68% busy, with a p95 of about 27.7 ms and no errors. "A celebrity joins" has a p95 of about 21.4 ms and no errors: Redis rises to about 24% busy and answers the celebrity's profile views, so Neo4j stays at about 35%.

The cache is what lets 2 Neo4j instances be enough. Without Redis, the same 2 instances fail "A celebrity joins" with about 8.4% errors, because every profile view reaches the graph. A third instance would pass it, but the design then costs about $1,137 per month; Redis costs $24.

For the cost challenge, a proof design comes in at 77% of the reference's cost, under the 80% target. It keeps the same shape with 5 App Servers and a 0.5 GB Redis.

## Why the first try breaks
A common first try keeps the same ALB, 8 App Servers and Redis, but stores everything in one PostgreSQL database and answers suggestions with the self-join. It costs about $869 per month and passes "A normal evening" with a p95 of about 40.3 ms, but PostgreSQL is already about 59% busy, most of it from suggestions.

"Suggestions move to the home screen" breaks it. Four times the suggestions is more join work than 100 connections can do. PostgreSQL runs at 100% busy, its queue overflows, the App Servers fill up waiting for it, and about 46.2% of requests fail, with a p95 of about 712 ms. "A celebrity joins" breaks it too, with about 23.5% errors: tripled traffic means tripled joins.

The point: pick the store whose access pattern matches the question. "Who do my follows follow?" is a walk along relationships. A graph database stores those relationships so it can walk them, while SQL rebuilds them with a join every time. And whatever store you pick, the views of a few famous profiles belong in a cache.

## What the simulator leaves out
Every member here follows about 60 accounts; real follow counts vary widely, and a suggestion query usually samples or caps them. Suggestions are often precomputed in the background and cached; here they are worked out on every request. A store with 50 million members would be sharded, which this graph card doesn't model. In "A celebrity joins" the Metrics tab shows about 9.5% stale reads: profile views that read the celebrity's follower count in the moment between a follow's commit and its write to Redis. The problem doesn't limit them, because a follower count a moment behind does no harm.

## Things to try
- Remove Redis from the reference and run "A celebrity joins". Then add Neo4j instances until it passes, and compare the cost.
- Lower Neo4j to 1 instance and run "Suggestions move to the home screen".
- In the first try, add PostgreSQL shards or read replicas until the home-screen test passes. Compare the bill with the graph database.
