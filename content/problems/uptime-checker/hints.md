## 1

A Worker keeps its slot until the site answers. How long does a check hold a slot when the site refuses the connection, and how long when the site accepts it and then says nothing at all?

## 2

The statement already tells you how long a check is worth waiting for: after 2 seconds the site counts as down. A Worker that keeps waiting past that point learns nothing, and its slot is missing for the next check in the queue. Give up on the call, and let the check record "down".

## 3

A cron Scheduler publishes to a RabbitMQ Queue. One Celery Worker card consumes it: 8 instances, a concurrency of 64, a service time of 5 ms and a call timeout of 2,000 ms. It writes results to an InfluxDB Time-Series Database.
