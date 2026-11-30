# Notification Digests

## The product

You run the morning digest for a team chat app. Instead of a ping for every mention, people can ask for one email a day: everything that happened while they were away, grouped by channel. People read it with their first coffee, so it has to be in their inbox by 7:00. A digest can only be built once the night's activity is in, so the job starts at 6:50. That leaves ten minutes to build and send every digest. A digest that arrives at 7:20 is one nobody reads.

## What you must meet

| Goal | Target |
| --- | --- |
| Digests | 30,000 every morning |
| Every digest sent | Within 600 s of the job's start |
| Error rate | 0.1% or less |
| Lost digests | None |
| Budget | $3,600 per month |

## The traffic

There is no user traffic to serve: the morning job is the whole workload.

- **Build and send this morning's digests**. At 6:50 a Scheduler starts a Batch job of 30,000 tasks, one per digest. Each task takes about 0.3 executor-seconds to gather a user's notifications and render them, plus the Batch card's overhead to start the task (200 ms by default), and it reads the user's notifications from a database. Then the digest is sent through the email provider. The task can call the provider itself, holding its executor until the provider answers, or publish the digest to a queue and let a Worker send it.

The email provider answers in about 150 ms at the median, with a slow tail that reaches 1 s at p99. It accepts at most 200 calls a second from your account; a call over the limit is refused.

The job is judged by when its last digest is sent. The test runs for 700 s, so a job still going at the end has missed the deadline.

## The tests

One test is visible. You can run it as often as you like:

- **An ordinary morning**: the job above, with the provider at its usual speed.

One more test is hidden, and you see only its name: **The email provider is slow this morning**. Your design has to pass both.
