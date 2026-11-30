# Embedded Analytics per Customer

## The product

Your platform hosts online shops for about 4,000 merchants. Each merchant's admin pages include an analytics dashboard: sales by day, top products, where visitors come from. The dashboard is a grid of tiles, and each tile is one query against your Snowflake warehouse, filtered to that merchant's data.

The tables are reloaded once an hour, so between loads a tile asks the same question and gets the same answer. Most merchants have several people looking at the same dashboard, and they reload it often: about 70% of tile queries repeat one that already ran since the last load. Snowflake's result cache can answer those without scanning anything.

Most merchants are small. One is not: a retail chain with hundreds of stores, whose tiles read ten times as much data as anyone else's.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 51 tile queries/s |
| p95 latency | 1.5 s or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $4,200 per month |

## The traffic

- **Load a dashboard tile for a small merchant** (about 50 a second). The merchant's browser calls your App Server, which sends the tile's query to a Data Warehouse. A tile reads 0.03 GB; 70% of them repeat an earlier query.
- **Load a dashboard tile for the largest merchant** (about 1 a second). The same path. A tile reads 0.3 GB; half of them repeat an earlier query.

A query's time in the warehouse is its Query overhead (300 ms) + the data it scans ÷ its Scan rate per query (1 GB/s). With the Result cache on, a repeated query is answered in a tenth of the overhead, 30 ms, and scans nothing. While it runs, every query holds one of the warehouse's slots (Instances × Concurrency per instance); the others wait in line, and a full line refuses new ones. The instances share their scan rate: two instances scan 2 GB a second between them, and a single query never scans faster than one instance's 1 GB/s. A tile waits up to 5 s (the Client's default Timeout); after that it shows an error.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **Next year: three times as many merchants** and **The largest merchant gives the dashboard to all its store managers**. Your design has to pass all three.
