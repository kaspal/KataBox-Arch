## 1

When an event breaks the contract, who finds out, and when? With a plain Queue, the Orders service gets its acknowledgement and moves on; the Invoice workers fail the event three more times, and then it waits in the dead-letter queue. How many orders is that in 30 s, at 300 a second, a quarter of them broken?

## 2

Check the contract at publish: turn on the Queue's schema check, so a broken event is refused while the Orders request is still waiting for its answer. Nothing unreadable reaches the Billing team. But a refused order is an error, and a quarter of 30 s of orders is about 4% of the test. A try that lands on an Orders instance still on the old build would go through.

## 3

Wire the web shop through an AWS ALB to 2 Go App Servers (the Orders service) and 2 Generic Microservices (the Billing API). The Orders service publishes to a RabbitMQ Queue with "Check schemas at publish" on and a Dead-Letter Queue wired, consumed by 8 Celery Invoice workers that write to a PostgreSQL Billing database. Set the web shop's Retries to 2.
