# Editorial

## Where the load goes

19,600 product reads and 400 updates arrive each second. A product read costs the database about 20 ms, so a PostgreSQL card with 100 slots answers about 5,000 of them a second. The reads alone would need four database cards. The cache is what makes the design affordable: with 16 GB every product fits, and with a TTL of an hour almost every read is a hit. On a normal day the primary is about 11% busy, mostly with updates, and the replica about 1%.

So the database is sized for the misses, and the misses are few until the cache cluster changes shape. When a node joins or leaves, every key the client now places on a different node misses once:
- with **hash mod nodes**, a key's node is `hash mod n`. Going from 8 to 9 nodes changes that answer for about 8 keys in 9 (1 − 1/9). Losing one of 8 changes it for about 7 in 8;
- with **consistent hashing**, each node owns slices of a ring. A new node takes about 1/9 of the keys from the others; a lost node hands its 1/8 to its neighbours. Every other key stays where it was.

The first case is close to emptying the whole cache at peak. The second is a small, short surge the database can take.

## The reference design

Shoppers reach 6 Go App Servers through an AWS ALB. The App Servers read a Redis Cache of 8 nodes and 16 GB with a TTL of 3,600 s and **key placement set to consistent hashing**. Misses go to a PostgreSQL primary with one replica (a Replicate edge), and updates go to the primary. Both SQL cards keep the 20 ms service time the statement fixes.

It costs about $1,160 per month: $420 for the App Servers, $260 each for the primary and the replica, $195 for the cache and $25 for the load balancer. A normal day has a p95 of about 19.8 ms, with the App Servers about 41% busy and the cache about 22%. The evening peak (1.3 times the traffic) keeps the p95 at about 19.8 ms, with the App Servers about 47% busy.

"A ninth cache node joins at peak" changes the cluster to 9 nodes 20 s in, for good. About one key in nine moves. The misses for those keys reach the database at once, then fade as each key is filled again. Over the test the primary is about 24% busy and the replica about 14%. The p95 is about 28.2 ms, with no errors.

"A cache node dies and is replaced 20 s later" moves keys twice: to 7 nodes at 20 s, and back to 8 at 40 s, when the replacement starts empty. The primary is about 33% busy over the test and the replica about 23%. The p95 is about 33.7 ms, with no errors.

Props changed from their defaults:
- **Cache key placement: consistent hashing** (default hash mod nodes). This is the lesson: it decides whether a node change moves a ninth of the keys or nearly all of them.
- **Cache memory 16 GB** (default 2 GB). 4 million products of 2 KB need 8 GB. With 2 GB, three quarters of the catalog never fits, every read of it goes to the database, and even a normal day fails with a p95 of about 50.1 ms.
- **Cache TTL 3,600 s** (default 300 s). A product changes rarely. With 5 minutes, keys in the long tail expire before their next read: on a normal day the primary is about 65% busy instead of 11% and the p95 is about 47.2 ms, and the node joining pushes it to about 50.1 ms, a breach.
- **App Server instances 6** (default 2). With 2 instances, the slots fill on a normal day and about 18.5% of requests are dropped. With 6 they are about 41% busy, so the slots held while a surge of misses waits on the database don't run out.
- **One replica**. The node that dies and comes back moves keys twice in 20 seconds. Without the replica, that test fails with a p95 of about 58.7 ms.

The cache's `stampede_guard` (coalescing misses for the same key) is left off. Here it changes nothing measurable: the moved keys are spread over millions of products, so two misses for the same key rarely overlap.

For the cost challenge, a proof design costs $783, 67% of the reference. It keeps the same shape with Aurora PostgreSQL cards ($190 each instead of $260), 4 App Servers and 8 GB of cache, which still holds the whole catalog. Its App Servers are about 79% busy in the node-loss test, with little room left.

## Why the first try breaks

The obvious first try is the same design with the cache's key placement left at its default, hash mod nodes. It costs the same $1,160 and passes both visible tests exactly as the reference does: the placement makes no difference until the node count changes.

When the ninth node joins, about 89% of the keys move at once. The reads for them all miss and go to the database together: over the test the primary is about 70% busy and the replica about 63%, against 24% and 14% with a ring. The App Servers hold their slots while they wait, run out of them and drop requests. About 28.4% of all requests in the test fail, and the p95 reaches about 363 ms. Losing a node is worse, because the keys move twice: about 32.5% of requests fail, and the p95 is about 393 ms.

The way out with modulo placement is a database sized for a full flush at peak, paid for every month to cover an event that happens every few weeks. The point is this: with modulo placement, every node change empties nearly the whole cache. A hash ring limits the damage to one node's share, so the database only needs room for that share.

## What the simulator leaves out

A real hash ring places each node at many virtual points so the slices stay even; here the moved share is exactly the formula above. Real cluster clients (Redis Cluster's hash slots, Memcached clients with ketama) can also migrate keys in the background or redirect clients, which the simulator doesn't model. Capacity doesn't change with the node count in this model, as if a lost node were replaced empty at once. Updates don't invalidate the cached product, so the run reports stale reads; this problem doesn't limit them.

## Things to try

- Switch the reference's key placement to hash mod nodes and run the hidden tests. Watch the database's busy share and the App Servers' drops in the seconds after the change.
- Remove the replica and run both hidden tests. Which one fails, and why that one?
- Set the cache's TTL back to 300 s and compare the database's load on a normal day.
