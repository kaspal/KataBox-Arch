# Election Night Results

## The product

You run the results site for a national election. Every county sends its counts as it tallies them, and the site shows them on a page per county, per state and for the whole country. All evening the traffic is modest. Then the polls close, and millions of people open the results and keep hitting refresh to see the numbers move.

The numbers must be fresh. TV networks quote the site on air, so a page may be at most 5 seconds older than the counts in the database. That is the whole budget for staleness: a page is built from the database's current counts, and only the finished page may be kept as a copy, for at most 5 seconds. There is no push: people refresh their browsers, and the site answers each refresh.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 500 rps |
| p95 latency | 300 ms or less |
| Availability | 99.9% or more |
| Error rate | 1% or less |
| Stale reads | 5% or less |
| A finished page kept as a copy | 5 s at most |
| Budget | $2,500 per month |

## The traffic

Requests reach your Results service, an App Server, through an edge if you want one.

- **Refresh a results page** (99%). Building a page takes the Results service about 80 ms: it reads the counts from the database and renders the totals, the percentages and the map. There are 4,000 pages, and the national and big-state pages get most of the refreshes. A finished page is cacheable, so a CDN can serve it.
- **A county reports new counts** (1%). The Results service takes the new counts, and they are written to the database, by the service itself or by a Worker behind a queue. Latency is measured until the counts are written. Big counties report often, so the busiest pages change many times a minute.

A read is stale when it is answered from a copy made before the page's latest counts were written: a cache in front of the database, or a database replica that hasn't caught up. The simulator doesn't count a CDN's copies, so the 5-second rule for them is yours to keep.

## The tests

One test is visible. You can run it as often as you like:

- **The evening before the polls close**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The polls close**. Your design has to pass both.
