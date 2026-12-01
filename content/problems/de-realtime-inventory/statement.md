# Near-Real-Time Inventory

## The product

A retailer has 100 stores, each stocking about 2,000 items: 200,000 stock counts. The stock database, PostgreSQL, is the record: every till sale, delivery and return commits a change there. The website and the store app show "4 left at your store" and "pick up today" from a read model, a Redis copy of each count, so that thousands of shoppers a second never touch the database.

The question is how fresh that copy is. A shopper who drives to a store for the last unit, because the app said it was there, has been let down by a stale read. The business wants every change in the read model within a second of its commit, and very few reads that show an outdated count, also during the weekend sale.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 5,050 requests/s |
| p95 latency (stock changes measured until the read model has them) | 500 ms or less |
| Stale reads | 5% or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost changes | 0 |
| Budget | $1,200 per month |

## The traffic

- **Check an item's stock at a store** (about 5,000 a second). The app may pass a load balancer and reaches your App Server, which reads the count from the Cache (cache-aside). On a miss it reads PostgreSQL and fills the Cache.
- **A sale or delivery changes an item's stock** (about 50 a second). The App Server commits the change to PostgreSQL. Then change data capture takes over: PostgreSQL publishes each committed change to a Stream (a Publish edge from the database, standing for Debezium reading the write-ahead log). A consumer, a Worker or a Stream Processor, takes it, reads the item's open reservations from PostgreSQL to work out how many units can still be promised, and writes the result into the Cache. A change is measured to completion: from the till until the read model has it. The till's own answer leaves at the commit.

Popular items are both checked and sold more often than the rest. A read is **stale** when the Cache's copy of that count is older than the count's latest committed change.

A Stream hands out one change per partition at a time, and a consumer holds a slot (Instances × Concurrency per instance) while it reads the reservations and writes the Cache, about 10 ms in all. If the Stream is down or full, committed changes wait in PostgreSQL's log (its CDC buffer, 300 s) instead of being lost.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Weekend sale: twenty times the stock changes**. Shoppers check stock more often during the sale, too. Your design has to pass both.
