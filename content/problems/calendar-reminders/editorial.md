# Editorial

## Where the load goes

In a quiet minute, 1,000 reminders a second go out. Each one holds a Worker slot for the 5 ms of preparation plus the push provider's answer: about 64 ms in all, as the measured load below shows. So the steady work keeps about 64 slots busy. That is small.

The top of the hour is not. "The top of the hour" fires 15 times the quiet rate for 6 seconds, from 20 s into a 90-second run: 90,000 reminders in 6 seconds, about 84,000 more than a quiet minute would send in that time. Nothing can send them all in those 6 seconds, and nothing has to. Each reminder has 30 s. The broker holds the burst; the question is how fast the Workers drain it.

That pace has two limits. Below, the window: the pool must clear the backlog before its oldest reminders are 30 s late. Above, the provider: it accepts 6,000 calls a second, and a pool that sends faster gets refused.

## The reference design

The reminder clock (a cron Scheduler) publishes to a RabbitMQ Queue left at its defaults. One Celery Worker card, Push senders, consumes it: 10 instances at a concurrency of 32 (raised from 8, because a send mostly waits on the provider) and a service time of 5 ms. That is 320 slots. At about 64 ms per send, they deliver about 5,000 reminders a second, under the provider's 6,000.

It costs about $790 per month: $700 for the senders, $70 for RabbitMQ and $20 for the cron. In a quiet minute the senders are about 20% busy and the p95 delivery time is about 175 ms.

On the hour, the queue grows for 6 seconds, then the senders drain it at about 4,000 a second above the steady 1,000. The p95 delivery time is about 11.6 s, well inside the 30 s window, with nothing refused or lost. The senders are about 40% busy over the run: most of the time they wait for the next hour, and that idle capacity is what the window buys.

For the cost challenge, a proof design with 5 sender instances costs $420, 53% of the reference. It passes, but its p95 on the hour is about 29.5 s, just under the limit: a slightly busier hour and it misses the window.

## Why the first try breaks

A common first try is the same clock and queue, with one Celery Worker card, Reminder job, sized for the quiet minute: 3 instances at a concurrency of 32, 96 slots. It costs about $300, and in a quiet minute it is about 68% busy, with the same p95 of about 175 ms.

On the hour it can send only about 1,500 reminders a second, 500 above the steady load. The 84,000 extra reminders take minutes to clear, and reminders due after the burst wait behind them too. The p95 delivery time is about 54.4 s, past the 30 s limit. Nothing is lost: the queue kept every reminder. They are just late, and a late meeting reminder has failed.

Making the pool much bigger is not the answer either. With 20 instances, the senders run at well over 6,000 calls a second while the backlog lasts. The provider refuses the excess, each refusal spends a retry, and 67 reminders ran out of retries and were lost (it also costs $1,490, over the budget). With 30 instances, 3,586 were lost.

The point: a burst you know is coming does not need capacity for its peak. It needs a queue to hold it and a sender pace that fits between two limits: fast enough to finish inside the delivery window, and slow enough to stay under the provider's rate.

## What the simulator leaves out

The test packs one top of the hour into a short run; a real day has one every hour, and smaller ones at :15, :30 and :45. Real push providers have per-device and per-app limits, not only one per account. A real reminder service often fetches each minute's reminders a little early and spreads them over the minute, which this route doesn't model. The push provider's price per call is not billed.

## Things to try

- Set Push senders to 5 instances and run the top of the hour. Compare its p95 with the 30 s limit.
- Set Push senders to 20 instances and look at the lost reminders and the bill.
- Set the queue's retry limit to 10 with 20 senders, and see whether the losses go away and what happens to the p95.
