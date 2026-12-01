## 1

On a normal day 60 emails a second go out, well under the provider's 100. What happens to the sign-ups in a second when 120 people sign up, and the provider takes only 100 of them?

## 2

The provider's limit is a fact you can't change, but the email can wait a little. Hand it to a queue, and the burst waits there instead of failing. Then look at who calls the provider: the Workers send as fast as their slots allow. If their slots can send more than 100 a second, the extra calls are refused, retried a few times, and given up.

## 3

Wire the App Servers to a RabbitMQ queue, and have Celery Mailers consume it and call the provider. A message holds a Mailer's slot for about 0.4 s (its own work plus the provider's answer), so 32 slots send at most about 84 a second: under the limit, and above the 60 a second of a normal day. 2 instances with a concurrency of 16 give that. 2 Go App Servers behind an AWS ALB and a PostgreSQL card are enough for the rest.
