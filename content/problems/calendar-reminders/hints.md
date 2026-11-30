## 1

On the hour, the clock fires a whole hour's worth of meeting reminders in a few seconds. The broker can hold them. What decides whether the last of them still arrives within 30 s?

## 2

A Worker pool sends at a fixed pace: its slots divided by the time each send holds a slot (the 5 ms of preparation plus the provider's answer). Count how many reminders the burst leaves waiting and how fast the pool must drain them to stay inside the window. Then check the other side: a pool that sends faster than the provider's 6,000 calls a second gets refused, and every refusal spends one of the message's retries.

## 3

Keep the Scheduler publishing to a RabbitMQ Queue at its defaults, and give it one Celery Worker card with 10 instances at a concurrency of 32 and a service time of 5 ms. That is 320 slots, about 5,000 sends a second: fast enough to clear the burst well inside 30 s, and still under the provider's limit.
