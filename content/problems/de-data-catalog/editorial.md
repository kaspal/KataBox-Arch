# Editorial

## Where the time goes

At peak, 225 searches and 25 crawls arrive a second. The crawls are light work for the store; the searches decide the design.

A catalog search looks for words anywhere in a table's name or description. In SQL that is `LIKE '%word%'`, and a leading wildcard can't use an ordinary index: each search reads all 2.5 MB of metadata, about 200 ms at the median. A PostgreSQL card runs 100 queries at once, so it finishes at most about 100 ÷ 0.2 = 500 searches a second, and only when every connection is busy all the time. On a normal day 225 a second keep about 45 connections busy. On Monday morning, 2.5 × 225 ≈ 560 a second need about 112: more than the card has.

A Search Index does that reading once, when a crawler writes the table's metadata, and then answers a search in about 20 ms. An Elasticsearch card has 26 search threads (2 shards of 13), so it finishes about 1,300 searches a second, at a similar price.

The searches have no hot spot to cache: 2,000,000 different searches with a flat popularity (Zipf 0.6) mean that almost every search is new. That is why there is no cache in this problem.

The crawls are a sizing question. A crawl holds a connector slot while the source's API answers (about 150 ms at the median, with a slow tail) and while the write is stored: about 0.3 s on average. 25 crawls a second keep about 8 slots busy; when a new warehouse is connected, five times the crawls keep about 40 busy.

## The reference design

An AWS ALB sends the searches to 2 Go App Servers, which run them on an Elasticsearch Search Index at its defaults. An Airflow Scheduler publishes the tables to crawl to a RabbitMQ Queue. Kafka Connect, 2 instances with a concurrency of 32 (64 slots), takes each table from the Queue, asks the source's metadata API about it and writes the answer into the same Elasticsearch.

It costs about $645 per month: $250 for Elasticsearch, $140 for the App Servers, $140 for Kafka Connect, $70 for RabbitMQ, $25 for the ALB and $20 for Airflow.

On "A normal working day" the p95 is about 240 ms, with no errors. That p95 comes from the crawls, measured to completion; a search answers in a few tens of milliseconds. Elasticsearch is about 23% busy and Kafka Connect about 12%.

"Monday morning: two and a half times the searches" runs about 560 searches a second for 90 s. Elasticsearch is about 54% busy, and the p95 is about 93 ms (the searches are now an even larger share of the requests), with no errors.

"A new warehouse is connected: five times the crawls" runs 125 crawls a second for 90 s. Kafka Connect is about 60% busy, Elasticsearch about 32%, and the p95 is about 489 ms, with no errors and no lost crawls.

Why Kafka Connect has 2 instances with a concurrency of 32: at its defaults (1 instance, 4 slots) it can't keep up even on a normal day, since about 8 crawls need to be in flight. The Queue holds the rest, nothing is lost, but the p95 grows to about 27 s. With 1 instance of 32 slots the normal day passes, and the new warehouse fails with a p95 of about 16 s: 40 crawls in flight need more than 32 slots.

For the cost challenge, the search found no design under 80% of the reference's cost that passes every test (its best was $555, 86%), so this problem has no challenge.

## Why the first try breaks

A common first try keeps the catalog where tables usually live: a PostgreSQL SQL Database. The App Servers search it with `LIKE`, and the same crawlers write into it. It costs about $655, about the same as the reference, and passes "A normal working day" with a p95 of about 632 ms. PostgreSQL is about 56% busy.

On Monday morning it falls over. About 560 searches a second, each holding a connection for about 200 ms, need more connections than PostgreSQL has. Its queue fills, the App Servers wait on it until their own slots run out, and about 27.1% of the requests fail, with a p95 of about 3.3 s. The crawlers are fine; the store can't keep up with the reads.

More databases are an expensive way out. A PostgreSQL replica (reads spread over both) costs about $915 and still fails Monday with about 10.3% errors, because the 2 App Servers now run out of slots while they wait about 200 ms on each search. With a third App Server it passes, at about $985 a month, over the $900 budget. More App Servers alone don't help: with 4 and one PostgreSQL, about 83.3% of the requests fail on Monday.

The point is this: a search for a word anywhere in a description is a full read of the catalog in a database, every time. A search index does that reading once, when the metadata is written, so the connectors that crawl the sources should write into the index, and the searches should run there.

## What the simulator leaves out

Relevance, ranking, synonyms and typo tolerance aren't simulated: a search is just a 20 ms call that returns 6 KB. The cost of a `LIKE` scan is modelled as a time that grows with the data read; a real one also depends on the table's layout and the cache. PostgreSQL's own full-text search (`tsvector` with a GIN index) would avoid the scan, but the simulator can't tell it from a `LIKE` scan, so this problem uses a Search Index. Lineage, usage statistics, access rights and column-level profiles, which real catalogs also collect, aren't part of this problem. Each source's API is one provider with one latency; real sources each have their own limits. Kafka Connect's price is a teaching figure.

## Things to try

- Set Kafka Connect back to its defaults and run "A normal working day". Watch the Queue's backlog grow.
- Give the first try a PostgreSQL replica, then a third App Server. Compare the cost with the reference.
- Lower Elasticsearch to 1 shard (13 threads) and work out whether Monday's 560 searches a second still fit.
