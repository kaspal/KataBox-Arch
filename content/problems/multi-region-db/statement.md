# Multi-Region Database

## The product

You run the orders database of an online store that sells in America, Europe and Asia. Shoppers look up their orders all the time, and place or change one now and then. The store's App Servers already run in three cloud Regions; your job is the database behind them. The company's rule is strict: once a shopper has seen "order confirmed", that order must exist, even if a whole Region is lost a moment later. A few seconds of failed checkouts during an outage are acceptable. A confirmed order that silently disappears is not.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 3,000 requests/s |
| Reads | 90% of requests |
| p95 latency | 450 ms or less |
| Availability | 99.9% or more |
| Budget | $2,000 per month |
| Confirmed orders lost | None |

## The traffic

Shoppers reach the store through an edge, such as DNS and a Load Balancer in each Region, then an App Server, the Orders API, and then a SQL database. There are 5 million orders, and their popularity follows a Zipf 0.8 curve: recent orders are looked up more than old ones.

- **Look up an order** (90%). The App Server reads the order from the database.
- **Place or update an order** (10%). The App Server writes the order to the database's primary.

You can place cards in Regions. A call between two Regions takes 70 ms each way. A read goes to a database member in the caller's own Region when there is one; a write always goes to the primary, wherever it is.

By default a primary confirms a commit at once and sends it to its replicas, which are about 50 ms behind. A SQL card's `sync` setting can make the commit wait for one replica, or for a majority of the members, before it is confirmed. If the primary dies, a replica is promoted after the failover time, and whatever the old primary confirmed but hadn't yet sent is lost.

## The tests

One test is visible. You can run it as often as you like:

- **Normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **The primary's Region goes dark** and **A replica's Region goes dark**. Your design has to pass all three.
