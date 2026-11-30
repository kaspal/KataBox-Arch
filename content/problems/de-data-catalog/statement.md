# Data Catalog

## The product

Your company has data in many places: two warehouses, a lake, a dozen production databases. Together they hold about 200,000 tables. Nobody knows them all, so analysts waste hours asking in chat where the "real" orders table is.

You build the data catalog: a search box over every table in the company. An analyst types a few words ("refund", "churn by region") and gets the matching tables, with their owner, description and columns. The catalog doesn't hold any data itself, only metadata: names, descriptions, column names and owners.

That metadata changes all the time, so the catalog crawls it. A schedule hands out the tables to crawl, and crawling connectors ask each source's metadata API (a warehouse's information schema, a database's catalog) about one table at a time and store what they learn in the catalog.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 250 requests/s: 225 searches and 25 table crawls a second |
| p95 latency (searches, and crawls to completion) | 1,000 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost crawls | 0 |
| Budget | $900 per month |

## The traffic

- **Search the catalog** (90%). An analyst's search may pass a load balancer and reaches your App Servers, which run it on a Search Index or on the SQL Database where the catalog is stored. There are about 2,000,000 different searches, and none is much more popular than the others (a Zipf popularity of 0.6). A page of results is about 6 KB.
- **Crawl a table's metadata** (10%). A Scheduler publishes the table to crawl to a Queue. A Data Connector (Kafka Connect, for example) takes it from the Queue, asks the source's metadata API about the table, and writes the answer to the Search Index or to the SQL Database. This latency is measured to completion: from the moment the Scheduler hands out the table until its metadata is stored.

Where the search runs matters:
- **On the SQL Database**, a few words anywhere in a name or a description means `WHERE description LIKE '%refund%'`. An ordinary index can't help with a leading wildcard, so each search reads every metadata row: about 2.5 MB of text. In the simulator, a SQL Database's time grows with the data a query reads, so a search takes about 200 ms at the median, where a lookup by key takes 5 ms. A PostgreSQL card runs 100 queries at a time.
- **On a Search Index**, the words were indexed when the metadata was written, and a search takes about 20 ms at the median.

The sources' metadata APIs answer in about 150 ms at the median, and 1.2 s at the 99th percentile. A connector slot holds a table from the moment it takes it until its write is stored, so the number of crawls in flight is capped by the connector's slots (instances × concurrency per instance).

## The tests

One test is visible. You can run it as often as you like:

- **A normal working day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **Monday morning: two and a half times the searches** and **A new warehouse is connected: five times the crawls**. Each runs for 90 s. Your design has to pass all three.
