# Data Contracts Between Teams

## The product

Two teams share one message format. The Orders team runs the Orders service: when a customer places an order, it publishes an "order placed" event to a Queue and answers the web shop. The Billing team runs the Invoice workers, which take each event from the Queue and write the order's invoice to the Billing database, and the Billing API, which shows invoices to customers.

The two teams agreed on the event's fields: the data contract. The Orders team deploys several times a day, usually as a canary: the new build goes to a quarter of the Orders instances first, and is rolled back if anything looks wrong. Last month a canary renamed a field (`total` became `amount`). The Orders service saw nothing wrong. The Invoice workers couldn't read the new events, retried them, and moved them to the dead-letter queue, and the Billing team spent a day finding and replaying them by hand.

You design the path between the two teams so that the next breaking change can't do that again.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 600 requests/s: 300 orders and 300 invoice views a second |
| p95 latency (invoice views, and orders to completion) | 1,000 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less; 1% or less while a canary ships an incompatible event (availability 99% or more) |
| Lost orders | 0 |
| Dead-lettered orders | 0 |
| Budget | $1,600 per month |

## The traffic

- **Place an order** (50%). The web shop's request may pass a load balancer and reaches the Orders service (App Server cards). It publishes the event to a Queue and answers. An Invoice worker (a Worker card) takes the event and writes the invoice to the Billing database (a SQL Database). This latency is measured to completion: from the order until its invoice is written. There are 5,000,000 order keys, about equally likely.
- **Open an invoice** (50%). The request may pass a load balancer and reaches the Billing API (Microservice cards), which reads the invoice from the Billing database. Recent invoices are opened more often (a Zipf popularity of 0.8).

Writing an invoice takes an Invoice worker about 100 ms at the median, plus the database write.

When a consumer can't read a message, the Queue redelivers it, up to its **Maximum retries** (3 by default). After that it goes to a Dead-Letter Queue, if one is wired from the Queue with a Publish edge, and otherwise it is lost. A dead-lettered order isn't lost, but it isn't invoiced either: someone has to find it, fix it and replay it. Every delivery of an unreadable message costs the worker its full service time.

A Queue can **Check schemas at publish (schema registry)**: each message is checked against the contract when it is published, and one that doesn't match is refused at once. The refusal is an error for the request that published it, so the Orders service sees its own bad deploy straight away.

The web shop is a Client card. Its **Retries** setting makes it try a failed request again after its Retry backoff (100 ms, doubling each try); a new try is a fresh request, so it can reach an Orders instance on the old build.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The Orders team's canary renames a field in a quarter of its messages for 30 s**. It runs for 90 s. Your design has to pass both.
