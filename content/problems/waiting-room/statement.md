# Virtual Waiting Room for a 1M-Person Sale

## The product
A games company sells a limited console bundle through its own online store. A million people have signed up to be told when the sale opens, and on the day they all have the page open, waiting. The moment it opens, they press Buy within the same few seconds.

Buying is a checkout in the store's SQL database: one transaction that reserves the stock, writes the order and its lines, and records the payment. It reads and writes about 192 KB of rows and index pages, so the database takes about 4 times as long as for a small write: about 20 ms at the median. The database runs 100 transactions at once (its concurrency).

A buyer can wait for their turn, as long as they get one. A page that says "you are in line" is fine; an error page is not, and nobody who pressed Buy may be dropped.

## What you must meet
| Goal | Target |
| --- | --- |
| Peak traffic before the sale | 400 requests/s |
| p95 time to a finished checkout, before the sale | 1 s or less |
| p95 time to a finished checkout, when the sale opens | 60 s or less |
| Availability | 99.9% or more |
| Errors | 0.5% or less |
| Buyers lost | 0 |
| Budget | $1,000 per month |

## The traffic
- **Join the sale and check out** (100%). The request may pass edge components, such as a load balancer, then reaches the store's front door on an App Server. From there, either:
  - the App Server runs the checkout in the SQL database's primary itself, and the buyer waits for it; or
  - the App Server puts the buyer in a Queue, the waiting room, and answers at once with a place in line. Admission Workers take buyers from the Queue in order and run their checkout in the SQL database's primary.

A buyer's time is measured from pressing Buy until their checkout is committed, whichever way it goes. Admitting a buyer takes a worker about 5 ms of its own work, plus the checkout call: set your Admission Workers' service time to 5 ms.

## The tests
One test is visible. You can run it as often as you like:
- **The day before the sale**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The sale opens**. Your design has to pass both.
