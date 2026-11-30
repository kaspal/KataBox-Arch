# Status Page

## The product

You run a SaaS product, and you are adding a public status page. It shows whether each part of the product is working, and the notes your team posts during an incident. On a quiet day few people look at it. When the product breaks, everyone does: customers, support agents and journalists all open the page at once, and they keep refreshing it.

Monitors that check the product's components send their results to the status page all the time. The page is only useful if it keeps working, and keeps taking those results, while the product itself is down.

The product keeps its data in one PostgreSQL cluster. In this problem, any SQL database card you place is that cluster: the company runs one for everything.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 400 requests/s on a quiet day |
| Page views | 99% of requests |
| p95 latency | 100 ms or less |
| Errors | 0.1% or less |
| Availability | 99.9% or more |
| Budget | $1,600 per month |

## The traffic

- **Check the status page** (99%). There are 200 pages: the main page, one page per component and the recent incidents. The main page gets most of the views (a Zipf popularity of 1.2). These answers are cacheable, so a CDN may serve them. On a miss, the request goes to an App Server, which may read a cache and then reads a data store.
- **A monitor reports a component's status** (1%, about 4 a second). An App Server writes the result to a data store.

## The tests

Two tests are visible. You can run them as often as you like:

- **A quiet day**: the traffic above, at peak.
- **Word of a slowdown spreads**: from 20 s in, for 30 s, all traffic is 20 times higher.

One more test is hidden, and you see only its name: **The product's database goes down**. Your design has to pass all three.
