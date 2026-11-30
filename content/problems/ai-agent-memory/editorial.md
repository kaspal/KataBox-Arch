# Editorial

## Where the load goes

The three kinds of memory are read in three different ways. Long-term memories are found by meaning: the agent doesn't know which fact it needs, so it asks for the 20 memories nearest to the query, a vector search. The episode is found by its id: the agent knows the session, so it is a key lookup in a NoSQL store, cheap and fast. A saved turn is a write by key to the same store, and to the cache so the next load sees it.

The vector search is the expensive part. At the peak, 350 recalls a second each take about 30 ms (a little more on average), so one shard of 16 searches at a time is about 80% busy. That passes a normal day, with little room.

Sharding changes less than it seems. A search's time grows with the logarithm of the vectors per shard, and a little with the shards whose answers it merges: about 30 ms on one shard, about 29.5 ms on four. Splitting the memories doesn't make a search faster. It makes more of them run at once: 16 per shard.

The hidden test, "At 9:00, scheduled routines plan for every user", doubles the recalls for the whole 90 s run (each routine runs planning steps, and each step recalls), and doubles all the traffic from 20 s to 60 s. At the top of it, 1,400 recalls a second want about 50 searches running at once.

## The reference design

An AWS ALB in front of 2 Go App Servers. Recall goes to a Qdrant Vector Database with "Vectors (millions)" set to 800 (the statement's count) and 4 shards: 64 searches at a time. Episodes live in a DynamoDB NoSQL Store with its defaults, behind a Redis Cache with its defaults (2 GB); saving a turn writes DynamoDB, then the cache, so a cached episode is never older than its last turn.

It costs about $1,722 per month: $1,040 for the 4 Qdrant shards ($260 each), about $494 for DynamoDB (mostly the writes), $140 for the App Servers, $25 for the ALB and $24 for the Redis. A normal day has a p95 of about 67.5 ms with no errors; the shards are about 20% busy.

At 9:00 the shards are about 56% busy over the run, and about three quarters busy at the top of the burst. The p95 rises to about 77.5 ms, with no errors.

Why 4 shards: 3 shards ($1,462) have 48 searches at a time for about 50 at the top of the burst, and the queue shows: about 2.2% errors and a p95 of about 508 ms. 8 shards ($2,762) are over the budget, and their p95 is about 65 ms: barely faster, as the formula says.

The cache is a small saving, not the lesson. Without it, DynamoDB serves every episode load, and the design costs about $1,751 instead of $1,722, with the same p95. It is kept fresh by the write on every saved turn; a cache filled only on misses would hand the agent an episode without its latest turn.

For the cost challenge there is no target: the search's best proof cost 99% of the reference. The shards are most of the bill, and three are not enough.

## Why the first try breaks

A common first try is the same design with a single Qdrant shard. It costs about $942 a month and passes "A normal day" with a p95 of about 71.6 ms: the shard is about 80% busy, and the queue is still short.

At 9:00 the shard gets about 1,400 searches a second and can finish about 450. The searches queue, and the App Servers wait for them: every recall holds an App Server slot while it waits, so the slots fill up, and the episode loads and saves that never touch the vector database fail with them. The test ends with about 55% errors and a p95 of about 1,541 ms.

The point is this: a vector search costs far more than a key lookup, and its time hardly depends on how you split the data. What sharding buys is parallel searches. Size the shards for the busiest moment of recall, and keep the lookups by id out of the vector database.

## What the simulator leaves out

The quality of recall is not simulated: the simulator doesn't know whether the 20 memories found are the right ones, or how many shards a real index needs for good recall. A user's memories all sit on one shard; a real engine might search every shard and merge. Writing new long-term memories (embedding them and adding them to the index) is not part of this problem. The search-time formula is a modelling choice, as the statement says. DynamoDB on demand has no capacity limit here beyond its partitions, and the cost per million writes is the registry's teaching price.

## Things to try

- Set the reference to 1, 2, 3 and 4 shards and run the hidden test each time. Where does the queue start?
- Set it to 8 shards and compare the p95 of a normal day with 4. Then compare the cost.
- Remove the Redis Cache and compare DynamoDB's cost.
