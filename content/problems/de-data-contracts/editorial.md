# Editorial

## Where the break shows

The canary sends events with a renamed field from 20 s to 50 s, on a quarter of the Orders messages. At 300 orders a second that is 30 × 300 × 0.25 = 2,250 broken events. The question is where each one is noticed.

With a plain Queue, nowhere near the cause. The Orders service publishes, the Queue accepts, and the order is answered as a success. The trouble starts on the other team's side: an Invoice worker can't read the event, the Queue redelivers it three times (each delivery costs the worker its 100 ms), and then it moves to the Dead-Letter Queue. Every broken order ends there, uninvoiced, until the Billing team finds it, fixes it and replays it. Nothing in the Orders team's dashboards moves.

With the schema checked at publish, the broken event never enters the Queue. It is refused while the Orders request is still waiting for its answer, so the error appears in the Orders service, during its own canary, where a rollback fixes it. The Billing team's workers only ever see events that match the contract.

The refusal has a price: a refused order is an error. 2,250 refused orders out of the test's 54,000 requests is about 4.2%, over the 1% limit. But the break is per message: a canary instance sends it, an old one doesn't. A retry of the refused order is a new request, and it reaches an old instance three times out of four. With 2 retries, an order fails only if all three tries are broken: one in 64, about 140 orders, about 0.26% of the test.

## The reference design

An AWS ALB sends the web shop's requests to 2 Go App Servers (the Orders service) and 2 Generic Microservices (the Billing API). The Orders service publishes each order to a RabbitMQ Queue with "Check schemas at publish (schema registry)" on. 8 Celery Invoice workers consume it and write the invoices to a PostgreSQL Billing database, which the Billing API reads. A Dead-Letter Queue stays wired to the Queue for failures that have nothing to do with the contract. The web shop's Retries are 2.

It costs about $1,195 per month: $560 for the Invoice workers, $260 for PostgreSQL, $140 each for the Orders service and the Billing API, $70 for RabbitMQ and $25 for the ALB. The Dead-Letter Queue costs nothing while it stays empty.

On "A normal day" the p95 is about 235 ms, with no errors: an invoice is written a few hundred milliseconds after the order. The Invoice workers are about 60% busy. They are 8 because 300 invoices a second, each holding a slot for about 0.13 s with its database write, keep about 38 slots busy, and 2 workers of 8 slots (the default) would hold only 16.

"The Orders team's canary renames a field in a quarter of its messages for 30 s" refuses about 2,980 publishes (the broken orders and the broken retries). About 0.26% of the requests fail, under the 1% limit, nothing is dead-lettered, nothing is lost, and the p95 stays at about 254 ms.

Why both changes: without the web shop's retries, the schema check alone gives about 4.16% errors in the canary, because every broken order is answered as a failure. Retries alone don't help a plain Queue: the publish succeeds, so there is nothing to retry, and the broken orders still go to the Dead-Letter Queue.

For the cost challenge, the search found a design that passes every test for about $775 (65% of the reference). The challenge is to reach 65% of the reference's cost: the reference keeps headroom on every tier, and other products are cheaper.

## Why the first try breaks

A common first try is the design the teams had: the same cards, a plain RabbitMQ Queue with a Dead-Letter Queue, and the web shop without retries. It costs the same $1,195 and passes "A normal day" with a p95 of about 235 ms.

In the canary it reports no errors at all. The Orders service publishes the broken events and answers every order as a success. On the Billing side, each broken event fails four times and is dead-lettered: about 2,269 orders end in the Dead-Letter Queue, against a limit of 0. The redeliveries also cost the Invoice workers about 14 points of busy time (about 74% instead of 60%), and the p95 rises to about 385 ms. Without the Dead-Letter Queue it is worse: the same 2,269 orders are lost.

Adding retries to this design changes nothing: about 2,269 orders are still dead-lettered, because the publish never failed.

The point is this: a data contract is only worth something if it is checked where the data is produced. A consumer that finds the break can only retry and park the messages, and the cleanup lands on the team that didn't cause it. Checked at publish, the break is an error in the producer's own deploy, small enough to retry and loud enough to roll back.

## What the simulator leaves out

The schema registry is a property of the Queue here: a check at publish that costs nothing. A real registry (Confluent Schema Registry, AWS Glue Schema Registry) is a separate service that the producer's client library calls and caches; it can be slow or down, and that isn't modelled. Compatibility rules (backward, forward, full) aren't modelled either: a message simply matches the contract or doesn't. The canary is modelled per message, as a share of the Orders service's publishes, rather than per instance; a retry is a fresh draw, which is how a retry behind a load balancer usually lands. The Orders team's rollback is fixed at 30 s: the simulator doesn't make it faster when the errors are visible, which is the real benefit in production. Replaying dead letters isn't simulated.

## Things to try

- Turn off the schema check in the reference and run the canary. Where do the broken orders go, and what does the Orders service see?
- Set the web shop's Retries to 0 in the reference. Compare the error rate with what the formula 2,250 ÷ 54,000 gives.
- Remove the Dead-Letter Queue from the first try and run the canary again.
