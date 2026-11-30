# Internal Service Discovery

## The product

Your company's shop is built from many small services. Before checkout and the cart can show a total, they ask the Pricing service for a quote, and Pricing records every quote it hands out in the Price DB, so checkout can honour it later. That is about 1,000 quotes a second at peak.

Callers don't know where Pricing runs. They look it up in the service registry: an internal DNS zone that answers "Pricing is at this address", and callers keep that answer for the record's TTL. Pricing runs in us-east, next to the Price DB, and a standby copy waits in us-west in case the main one dies. The standby has to write each quote to the Price DB in us-east, so its answers take about 150 ms instead of 30. Use it only when the main instance is gone.

Two things go wrong now and then. An instance dies, and callers must stop calling it soon. And the registry itself goes down for a short while, during an upgrade or a bad config push, and callers must keep finding Pricing anyway.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 quotes/s |
| p95 latency | 50 ms or less on a normal day |
| Errors | 0.1% or less on a normal day |
| Availability | 99.9% or more |
| Budget | $1,000 per month |

When the main Pricing instance dies, the standby may answer more slowly: a p95 of up to 300 ms, and at most 10% errors over the five-minute test. That means callers have to move to the standby well within a minute. While the registry is down for 20 s, at most 10% of the quotes over the two-minute test may fail.

## The traffic

- **Get a price quote** (100%). A caller looks Pricing up through an edge step, such as the registry, then calls a Pricing App Server, which writes the quote to the Price DB's primary. There are 200,000 products.

You can place cards in Regions. A call between two Regions takes 70 ms each way. The registry is a DNS card: its TTL decides how long callers keep an answer, and its routing (round robin or failover) decides which address it gives out. With failover routing it answers with the first target you wired while that one is healthy, and with the next one when it isn't.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal day**: the traffic above, at peak.
- **The main Pricing instance dies**: 20 s in, the first App Server card in your design dies for good, in a run of 300 s.

One more test is hidden, and you see only its name: **The registry is down for 20 s**. Your design has to pass all three.
