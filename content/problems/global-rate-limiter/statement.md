# Global Rate Limiter

## The product

You sell an address lookup API to businesses: send a street address, get back its coordinates. It runs in two Regions, us-east and eu-west, and each customer's calls go to the nearer one. Every lookup calls a map data provider, and your contract with it allows 1,700 calls a second for your whole account. Past that, it answers "429 Too Many Requests" to everyone, your best customers included.

So every customer's API key has a plan limit: **500 lookups a second, worldwide**. That is one number for both Regions together, not 500 in each. It exists so that no single customer, however badly their code behaves, can use up the provider's capacity that everyone shares.

Two more rules come from experience. A lookup must not wait on a call to the other Region just to check a counter: Europe's customers would pay for the ocean on every request. And the limiter is a safety net, not part of the product: if its counter store fails, lookups must keep working.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 requests/s |
| p95 latency | 150 ms or less |
| Errors | 0.1% or less |
| Availability | 99.9% or more |
| Budget | $450 per month |

## The traffic

Half of every customer's calls come from the Americas and half from Europe. A call passes at least one edge component, then a Lookup API App Server, which calls the map data provider (about 30 ms at the median, and at most 1,700 calls a second for the account).

- **Look up an address** (60%). Calls from 20 ordinary customers' keys, about 30 a second per key.
- **The largest customer geocodes its deliveries** (39%). One key, about 390 calls a second: close to its plan, and all legitimate.
- **Calls from one customer's runaway job** (1%). One more key, marked abusive. Turning its extra calls away counts as a success; turning away anyone else's calls counts as an error.

You can place cards in Regions. A call between two Regions takes 70 ms each way. A Rate Limiter keeps a token bucket per API key, in its own counter store: two limiter cards never share their counts. Its On failure prop decides what happens when that store is lost: Closed turns every request away, Open lets every request through, unlimited.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal day**: the traffic above, at peak.
- **A limiter loses its counter store**: 20 s in, the first Rate Limiter card in your design loses its store for 30 s.

One more test is hidden, and you see only its name: **One customer's job runs away worldwide**. Your design has to pass all three.
