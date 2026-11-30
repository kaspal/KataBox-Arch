## 1

Add up what one digest costs an executor: the build, the start-up overhead, and, if the task sends the email itself, the wait for the provider. Multiply by 30,000 and divide by your executors. Now ask which of those three parts you control, and which one the provider controls.

## 2

An executor waiting for the email provider is doing nothing, and it is the most expensive slot in the design. If the provider gets slower, every task gets slower with it, and the whole job slides toward 7:00. Let the Batch job only build: it publishes each finished digest to a queue, and cheap Worker slots do the waiting. Keep those Workers well under the provider's 200 calls a second.

## 3

Wire a cron Scheduler to an Apache Spark on Amazon EMR Batch card with 12 instances (48 executors), which reads a PostgreSQL database and publishes each digest to a RabbitMQ queue. 3 Celery Workers with concurrency 16 and a Service time of 10 ms take digests from the queue and call the email provider.
