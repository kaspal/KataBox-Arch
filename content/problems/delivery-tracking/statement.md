# Food Delivery Tracking

## The product

You run a food delivery app. While an order is on its way, the courier's phone sends its position every few seconds, and the customer watches a small scooter move across the map. The customer keeps a WebSocket connection open, and each new position of their courier is pushed down it. Nobody else watches that courier.

Only the latest position matters. When a new one arrives, the old one is worthless: the screen shows where the courier is now, not where they were. The trip history is kept by another system and is not part of this problem.

Evenings are busy, and bad weather makes them busier: when it rains, everyone orders at once.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 10,000 requests/s and 40,000 open connections |
| p95 latency | 250 ms or less |
| Errors | 0.1% or less |
| Availability | 99.9% or more |
| Connected customers | 99% or more in every second |
| Budget | $720 per month |

## The traffic

- **A courier's phone sends its position** (96%, 9,600 a second). The request may pass a load balancer and reaches an App Server, which writes the position, either into a cache used as a store or into a database. There are 40,000 orders on their way, and each courier sends about the same number of updates, so no key is hotter than another.
- **A customer opens the tracking screen** (4%, 400 a second). An App Server reads the latest position of the order's courier, from a cache or from a database.
- **Customers watching their order**. 40,000 customers hold a WebSocket connection, through a load balancer to a WebSocket gateway, from the start. Each one receives their courier's new position every 4 seconds on average: 10,000 pushes a second in all. For them, latency is the time to deliver a position, and a refused connection counts as an error.

There are no outside services in this problem.

## The tests

One test is visible. You can run it as often as you like:

- **A weekday dinner**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Rain on a Friday night**. Your design has to pass both.
