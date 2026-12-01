# Editorial

## Where the time goes

Each digest costs an executor 0.3 s of building plus the Batch card's 200 ms to start the task: 0.5 executor-seconds, or 15,000 for the whole morning. That part is yours: more executors finish it sooner. With 48 executors it takes a little over 310 s, about half the 600 s window.

Sending is a different kind of work. The provider takes about 150 ms at the median and up to 1 s in its tail, and whoever makes the call sits idle until it answers. If the task makes the call, the executor waits, and the wait is set by the provider, not by you. On a slow morning that wait grows, and every one of the 30,000 tasks carries it.

So the question is not how fast you can build, but who does the waiting.

## The reference design

A cron Scheduler starts the job at 6:50 on an Apache Spark on Amazon EMR Batch card with 12 instances, 48 executors. Each task reads the user's notifications from PostgreSQL, builds the digest and publishes it to a RabbitMQ queue: the executor is free again as soon as the queue takes the message. 3 Celery Workers with concurrency 16 and a Service time of 10 ms, 48 slots in all, take digests from the queue and call the email provider. It costs about $2,660 per month: $2,100 for the Batch card, $260 for PostgreSQL, $210 for the Workers, $70 for the queue and $20 for the Scheduler.

"An ordinary morning" runs for 700 s. The last digest is sent about 320 s after the job starts, about half the deadline, with no errors and nothing lost. The Workers are about 20% busy.

"The email provider is slow this morning" adds 300 ms to every call the provider answers. The builders don't notice: they never wait for the provider. The Workers do the waiting, about 47% busy now, and they still keep up with the roughly 95 digests a second the builders hand them. The last digest goes out about 329 s after the start.

The props changed from their defaults, and why:
- **Batch instances 12** (default 4). Building is 15,000 executor-seconds. With the default 4 instances, 16 executors, the job doesn't even finish within the 700 s test. With 8 instances it finishes in about 481 s: inside 600 s, but with little room. 12 gives about half the window as margin.
- **Worker concurrency 16 and 3 instances**. A sender spends nearly all its time waiting on the provider, so slots are cheap: concurrency up to 8 times the default costs nothing extra in this price model. 48 slots keep up with the builders even when every call takes 300 ms longer, and stay far from the provider's 200 calls a second.
- **Worker Service time 10 ms** (default 100 ms). Handing a finished digest to the provider is a small amount of work; the default would make each send look ten times heavier than it is.

There is a cost challenge for this problem: a design that passes both tests exists at about 65% of the reference's cost.

## Why the first try breaks

A common first try uses the same 12-instance Batch card, but each task sends its own digest: build, then call the provider, then finish. It costs about $2,380 per month, a little less than the reference, since it has no queue and no Workers. On "An ordinary morning" it passes: the last digest goes out about 452 s after the start. Each task now holds its executor for about 0.72 s instead of 0.5 s, because the executor waits for the provider.

On the slow morning each task waits about 300 ms longer, about 1.02 s in all. 30,000 tasks on 48 executors now need about 640 s, and the job misses 7:00. The Batch card is about 91% busy, almost all of it waiting.

Adding instances would get it back under the deadline, but each Batch instance costs $175 a month to wait on someone else's server. The point is this: give each kind of work the slot it deserves. Expensive executors build; cheap Worker slots wait on the provider; a queue between them means a slow provider slows only the sending, and the sending has room to spare.

## What the simulator leaves out

A real digest job reads notifications in bulk, a partition of users per task, and an email provider usually offers a batch send that takes many messages in one call. Here each task is one digest and each send is one call. Bounces, unsubscribes, time zones (most apps send at 7:00 local time, in waves) and the provider's own queueing are not simulated. A real Batch cluster is also usually started for the job and shut down after it; this price model bills its instances for the whole month.

## Things to try

- Remove the queue from the reference so the builders send their own digests, and run both tests. Compare the finish times.
- Lower the Workers' concurrency to 8 (24 slots) and run the slow morning. Who becomes the bottleneck?
- Set the Batch card to 8 instances. How close to the deadline does the job finish on each morning?
