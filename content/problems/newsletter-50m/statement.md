# Newsletter to 50 Million Readers

## The product

You run the email platform of a large news site. It sends two kinds of mail through the same outside email provider. Transactional mail is what a person is waiting for right now: a password reset, a sign-in code, a receipt. The newsletter is what 50 million readers get once a week, and a few smaller editions trickle out every day.

Nobody minds if their newsletter arrives an hour after the first one went out. Everybody minds if the password reset they just asked for takes a minute. And no email may be lost, of either kind.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 700 emails/s on a normal day |
| p95 latency | 5 s or less |
| Availability | 99.9% or more |
| Budget | $1,000 per month |
| Lost emails | None |

## The traffic

- **Send a transactional email** (30%). A product app calls the Mail API, an App Server, possibly through an edge component such as a Load Balancer. The API publishes the email to a broker, and a Worker takes it and calls the email provider. It is measured to completion: from the request until the provider accepts the email.
- **Send one newsletter email** (70%). A Scheduler, the newsletter job, publishes newsletter emails to a broker, and a Worker takes each one and calls the provider. Newsletter messages are marked as bulk work. They are measured only until the broker accepts them: the newsletter may take hours to go out.

On the weekly send, the job publishes the issue much faster than any provider could deliver it, and the rest waits in the queue.

The provider answers in about 150 ms at the median, with a slow tail that reaches 1.2 s. It accepts at most 1,500 calls a second from you. A call over that limit is refused (an HTTP 429) and fails, and the email has to be tried again. A Worker keeps its slot for the whole call.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day, newsletter trickling out**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **The weekly newsletter goes out to 50 million readers** and **A password-reset wave during the big send**. Your design has to pass all three, with errors under 0.1% and no email lost.
