# Editorial

## Where the time goes

600 searches arrive a second at peak. The cache answers the popular ones, and the rest go to whatever runs the search. On the SQL Database a `LIKE '%word%'` search reads every row, about 200 ms at the median; on a Search Index the same search takes about 20 ms, because the words were indexed in advance.

That factor of ten is the whole problem. A PostgreSQL card has 100 connections. At 200 ms a search, it finishes at most about 500 searches a second, and only if every connection is busy all the time. An Elasticsearch card has 26 search threads (2 shards of 13), and at 20 ms each it finishes about 1,300 a second for a similar price.

On a normal evening the cache keeps enough searches away from the database for either choice to work. On a Sunday evening, three times the searches arrive, and people look for new dishes: the searches spread over many more words, the cache has fewer of them, and most go through.

## The reference design

An AWS ALB sends the searches to 2 Go App Servers. They read results cache-aside from a Redis Cache (2 GB, TTL 300 s), and on a miss they search an Elasticsearch Search Index card, joined by a Replicate edge to a second Elasticsearch card. Every card is at its defaults. It costs about $689 per month: $500 for the two Elasticsearch cards, $140 for the App Servers, $25 for the ALB and $24 for Redis. The recipes stay in PostgreSQL, where the nightly job reads them; that database isn't on the search path, so it isn't part of the design.

On "A normal evening" the p95 is about 45 ms, with no errors. Each Elasticsearch card is about 7% busy.

"A search node goes down" kills the first Elasticsearch card at 20 s. For the few seconds until health checks notice, some searches are still sent to it and fail; then every miss goes to the replica. About 0.44% of the requests fail, under the 2% the test allows, and the p95 stays at about 45 ms.

"Sunday evening: three times the searches, for new dishes" triples the searches from 20 s, for 30 s, and flattens their popularity from Zipf 1.0 to 0.7 for the whole test. The p95 rises to about 55 ms, with no errors, and each Elasticsearch card is about 27% busy.

Why two Elasticsearch cards: one card has no copy to fall back on. Without the replica, the node loss makes about 18.6% of the requests fail: every search the cache can't answer, from 20 s to the end. The second card also doubles the search threads, which the Sunday rush uses.

Why the cache: it isn't what makes the design pass. Without it, the design costs about $665 and still passes all three tests, but the node loss gives about 1.67% errors, close to the 2% limit, because every search reaches the index. For $24 a month, the cache answers the popular searches without touching the index at all.

## Why the first try breaks

A common first try searches where the recipes already are: an AWS ALB, 2 Go App Servers, a Redis Cache, and the PostgreSQL database running `LIKE '%word%'`. It costs about $449 and passes both visible tests. On a normal evening the p95 is about 363 ms, and the database is about 38% busy.

On Sunday evening the database falls over. The searches that miss the cache each hold a connection for about 200 ms, the database is about 92% busy over the test, its queue fills, and the App Servers wait on it until their own slots run out. About 42.6% of all the requests fail, and the p95 reaches about 1.8 s.

More databases are an expensive way out. With a primary and one replica (reads spread over both) and 4 App Servers, the cost is about $849 and the rush still fails, with about 7.6% errors. With a third PostgreSQL card it passes, at about $1,109 a month, over the budget, and each card still reads all the recipe text for every search.

The point is this: a search for a word anywhere in the text is a full read in a database, every time. A search index does that reading once, when it builds the index, so each search costs a fraction of the time. And an index is a node like any other: give it a replica so losing one doesn't stop the search box.

## What the simulator leaves out

Relevance, ranking, stemming and typo tolerance aren't simulated: a search is just a 20 ms call that returns 8 KB. The cost of a `LIKE` scan is modelled as a fixed time per search; a real one grows with the table. Keeping the index fresh (the nightly job, or change data capture as in Marketplace Search) isn't part of this problem. A real Elasticsearch cluster places shard replicas on other nodes by itself; here a replica is a second card joined by a Replicate edge, and the card's replicas setting is a note only. PostgreSQL's own full-text search (`tsvector` with a GIN index) would also avoid the scan; the simulator has no way to tell it from a `LIKE` scan, so this problem uses a Search Index.

## Things to try

- Remove the second Elasticsearch card and run "A search node goes down".
- Remove the Redis Cache and run "A search node goes down" again. Compare the errors.
- In the first try, add PostgreSQL replicas one at a time until the Sunday rush passes. Compare the cost with the reference.
