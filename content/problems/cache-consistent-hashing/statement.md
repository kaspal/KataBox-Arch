# Cache Cluster with Consistent Hashing

## The product

You run the product catalog of a large online shop. Every product page asks your catalog service for the product: its name, price, pictures and stock. There are 4 million products. A few thousand of them get most of the views, but shoppers browse deep into the long tail too.

The catalog lives in PostgreSQL. Building one product's answer joins several tables, so a read takes about 20 ms on the database, far too slow to do for every page view. A Redis cache cluster in front of it answers almost every read. The cluster has 8 nodes today, and each product's key lives on one of them.

A cache cluster does not keep the same nodes forever. The operations team adds a node when memory runs short, and a node sometimes dies and is replaced. Each time, the client has to work out again which node holds which key.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 20,000 requests/s |
| Product reads | 98% of requests |
| p95 latency | 50 ms or less |
| Errors | 0.1% or less |
| Availability | 99.9% or more |
| Budget | $1,800 per month |

## The traffic

- **Show a product** (98%). An App Server may read a cache first. On a miss it reads the product from a data store and fills the cache. The 4 million products have a Zipf popularity of 0.8, and each cached product takes about 2 KB.
- **Update a product** (2%, about 400 a second). An App Server writes the new price or stock to the database's primary.

Two settings are fixed by what your team runs. Keep them on every card:

- **The Cache card's nodes: 8.** One Cache card stands for the whole cluster; its memory is the cluster's total. The Inspector's **key placement** decides which node holds a key: **hash mod nodes** (the default) or **consistent hashing (ring)**.
- **The SQL cards' service time: 20 ms**, the product query.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal day**: the traffic above, at peak.
- **The evening peak**: from 20 s in, for 30 s, the traffic is 1.3 times higher.

Two more tests are hidden, and you see only their names: **A ninth cache node joins at peak** and **A cache node dies and is replaced 20 s later**. Your design has to pass all four.
