# Core Banking Ledger Across Regions

## The product

You run the core ledger of a retail bank. Every card payment, transfer and salary is posted to it, and the bank's apps, branches and partners read balances from it all day. The bank runs in more than one cloud Region so that losing one doesn't stop it. The regulator's rule is simple: once the ledger has confirmed a posting, it must never disappear, whatever fails. A posting that fails can be retried; a confirmed posting that vanishes is money the bank can't account for. And there must never be two ledgers that each think they are the real one.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 2,000 requests/s |
| p95 latency | 800 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost postings | None |
| Budget | $2,600 per month |

## The traffic

The bank's apps and branches reach your Ledger API, an App Server, through an edge if you want one. There are 10 million accounts.

- **Read an account's balance** (70%). An App Server reads the balance from the SQL ledger. A read goes to a member of the database cluster in the App Server's own Region when there is one.
- **Post a transfer** (30%). An App Server writes the posting to the ledger's primary, wherever it is. If your design wires the App Server to a Coordination Service, it first takes a lock from it, and the lock is granted only to a side that reaches a majority of its members.

The ledger's replicas copy the primary asynchronously by default, about 50 ms behind. In this problem, when an asynchronous primary dies, the postings it confirmed in that last stretch had not reached any replica yet: they count as lost. A posting that two primaries both accept, one on each side of a network split, counts as a conflict.

## The tests

One test is visible. You can run it as often as you like:

- **A normal business day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **The primary's Region goes dark** and **The primary's Region is cut off for 30 s**. Both find the Region that holds the ledger's primary by themselves. Your design has to pass all three.
