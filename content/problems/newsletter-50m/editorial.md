# Editorial

## Where the load goes

On a normal day 210 transactional emails and 490 newsletter emails arrive each second, 700 in all. Every one of them ends in a call to the provider, and a sender holds a slot for the whole call: about 150 ms at the median, with a tail past a second.

The provider's limit, 1,500 calls a second, is the real ceiling of this system. 50 million emails at 1,500 a second take over nine hours, and no design can make that faster. So on the weekly send the queue always holds a long line of newsletter emails, and the design question is not how to empty it quickly. It is what a password reset does when it arrives behind that line.

## The reference design

The Mail API (2 Go instances behind an AWS ALB) and the newsletter job (an Airflow Scheduler firing every second) publish to the same RabbitMQ Queue, with priority turned on. The newsletter messages are marked bulk, so the queue hands every transactional email to the next free sender before any newsletter email that is waiting, however long that one has waited.

The senders are 7 Celery instances at a concurrency of 64: 448 slots, about 54% busy on a normal day, so they deliver about 1,300 emails a second at most. That is below the provider's 1,500 on purpose: the senders, not the provider, set the pace, and nothing is refused. The concurrency is raised from the default 8 because a sender spends almost all its time waiting on the provider.

The design costs about $745 per month: the senders $490, the Mail API $140, RabbitMQ $70, the Load Balancer $25 and the job $20. The p95 is about 786 ms, set by transactional emails waiting on the provider's slow tail.

"The weekly newsletter goes out to 50 million readers" triples the newsletter for 90 seconds: about 1,470 newsletter emails a second plus 210 transactional ones, more than the 1,300 the senders deliver. The senders are 100% busy and a backlog of newsletter emails builds in the queue, as it would for hours in real life. Transactional emails skip it: each one takes the next free slot, a few milliseconds away with 448 slots turning over. The p95 stays about 786 ms, nothing is lost, and the newsletter still gets every slot the transactional mail doesn't use.

"A password-reset wave during the big send" adds twice the transactional mail on top, 420 a second. That is still far below the senders' 1,300, so the p95 is about 802 ms.

## Why the first try breaks

A common first try is the same design with a plain first-in, first-out queue. It costs the same and passes the normal day with the same p95 of about 786 ms, because on a normal day the senders keep up and nothing waits.

On the big send, every transactional email joins the back of the line behind the newsletter emails published before it. The line grows all through the test, so the wait grows too: the p95 reaches about 25 s. In the reset wave it reaches about 36 s. Nothing fails and nothing is lost, the provider is never over its limit, and yet a person who asked for a password reset waits half a minute for it.

The obvious next try is more senders to drain the line faster. It doesn't work. With 12 sender instances the senders can call faster than 1,500 a second, so the provider refuses the excess: refused emails go back for a retry, run out of retries and are lost, 2,374 of them in the big send, while the p95 is still about 12.6 s. With 20 instances, 10,893 are lost. Even with priority on, 12 instances lose 2,327 emails, because transactional calls now get refused too. Under a provider's limit, the only thing you control is the order.

## What the simulator leaves out

Real providers often offer separate streams or IP pools for transactional and bulk mail, which does the same job one level down. Pacing by receiving domain, bounces and unsubscribes aren't modelled. The run lasts 90 seconds, not the nine hours of a real send, so the backlog here is a small slice of the real one.

## Things to try

- Split the work into two queues: the Mail API publishes to one with its own small sender pool, the newsletter job to another. Keep the two pools together under the provider's limit and compare the p95 with the priority queue.
- Lower the senders to 5 instances and run the reset wave. The transactional mail still goes first, but the newsletter gets fewer slots.
- Turn priority off and raise the queue's max retries, with a dead-letter queue, on a 12-instance pool. Nothing is lost, but watch the p95.
