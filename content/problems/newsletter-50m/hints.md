## 1

On the weekly send, the queue holds far more newsletter emails than the senders can deliver in a minute. Where in that line does a password reset requested right now end up?

## 2

Sending faster isn't the way out: the provider takes at most 1,500 calls a second, and calls over that are refused. Size the senders to stay under the limit, and change the order instead: transactional mail should be taken before any newsletter email that is already waiting.

## 3

Use a RabbitMQ Queue with priority on: the newsletter emails are bulk, so every transactional email is dispatched ahead of them. Publish both kinds to it (the Mail API and an Airflow newsletter job firing every second), and consume it with 7 Celery Mail sender instances at a concurrency of 64. That delivers about 1,300 emails a second, under the provider's limit.
