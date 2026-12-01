# Online Auction

## The product

You run the bidding backend of an online auction site. Thousands of auctions end every evening, each at a set time, and most bids on a popular item arrive in its last few seconds. A bid is accepted only if it beats the current top bid. Everyone watching an auction keeps the page open, with a WebSocket connection to your site, and each new top bid is pushed to them at once, so they know whether they are still winning. Two bids must never both be told they lead, and a lower bid must never replace a higher one.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 3,000 requests/s and 300,000 open connections |
| p95 latency | 200 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Connected watchers | 95% or more in every second |
| Budget | $1,800 per month |

## The traffic

There are three request types:

- **Bidders watching an auction**. 300,000 bidders hold an open WebSocket connection, through an edge to a WebSocket gateway, and are connected from the start. Each one receives a new top bid on average every 5 seconds, so the site pushes 60,000 messages a second in all. For a watcher, latency is the time a new top bid waits at the gateway before it goes out. A connection attempt that is refused counts as an error.
- **Open an auction page** (60% of the requests). An App Server reads the auction, through a cache if you add one, from the data store. 500,000 auctions are open, and the popular ones get most of the views (Zipf 1.0).
- **Place a bid** (40%). An App Server reads the auction's top bid from the data store, then writes the new top bid. 20% of the bids are on one of 50 auctions in their last seconds. If two bids both read the same top bid before either writes, both bidders are told they lead, and the lower bid can overwrite the higher one. The simulator counts that as a conflict.

The p95 counts requests and pushes together. There are far more pushes than requests, so a backlog of pushes shows in it at once.

## The tests

One test is visible. You can run it as often as you like:

- **A busy evening**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The last seconds of the big auctions**. Your design has to pass both.
