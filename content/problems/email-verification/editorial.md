# Editorial

## Where the load goes

At 100 requests a second, 60 are sign-ups and 40 are clicks on a link. Each sign-up ends in one call to the email provider, so on a normal day the provider sees 60 calls a second, well under its limit of 100. The data store and the App Servers have little to do.

The hidden test changes one number. From 20 seconds in, for 60 seconds, twice the traffic arrives: 120 sign-ups a second. That is 20 a second more than the provider accepts, about 1,200 emails over the minute, and no number of servers on your side changes the provider's limit. The only question is what happens to those 1,200 emails: do they fail, or do they wait?

## The reference design

A Client goes through an AWS ALB to 2 Go App Servers, which write the account and its token to PostgreSQL. For a sign-up, the App Server then publishes the email to a RabbitMQ queue and answers. 2 Celery Mailer instances with a concurrency of 16 (32 slots) consume the queue and call the provider. This costs about $635 per month: PostgreSQL $260, the App Servers $140, the Mailers $140, RabbitMQ $70 and the ALB $25.

The Mailers' slots are the throttle. A message holds a slot for its own work (about 100 ms) and the provider's answer (200 ms at the median, plus the slow tail). On a normal day the Mailers send 60 a second and are about 71% busy, which puts a message at about 0.38 s, so 32 slots send at most about 84 a second. That is above the 60 a second of a normal day and below the provider's 100. The concurrency was raised from 8 to 16 for exactly this: 2 × 8 = 16 slots would send about 42 a second, less than a normal day.

On a normal day the p95, from sign-up to the provider accepting the email, is about 671 ms, with no errors.

"Launch day: twice the signups for a minute" runs 180 seconds and allows a p95 of 60 seconds. The sign-ups themselves never wait for the provider: the App Server answers once the email is in the queue. During the burst the Mailers are about 92% busy and send as fast as their slots allow, under the limit, so the provider refuses almost nothing. The rest of the burst waits in the queue and goes out after it. The p95 is about 20.2 s, with no errors and no lost emails.

For the cost challenge, a proof design comes in at $495, 78% of the reference's cost, under the 80% target. It keeps the same shape with one App Server instance and one Mailer instance with a concurrency of 32: the same 32 slots on one machine, with no spare instance if it fails.

## Why the first try breaks

A common first try uses the same edge, 2 Go App Servers and PostgreSQL, and has the App Server call the email provider itself, inline, with no queue. It costs about $425 and passes "A normal day" with a p95 of about 529 ms, faster than the reference because there is no queue hop.

On launch day it fails. 120 sign-ups a second meet a limit of 100, and every call over the limit is refused at once. With no queue, a refused email fails the request, so the sign-up fails: 4.1% of all the run's requests end in an error, against a limit of 1%. That is about 970 people who tried to sign up on launch day and got an error page.

A second try adds the queue but gives the Mailers more slots, to empty it faster: 2 instances with a concurrency of 32 (64 slots). Now they try to send well over 100 a second during the burst. The provider refuses the extra calls, the queue retries each one after 1, 2 and 4 seconds, and the Mailers, still too fast, keep hitting the limit. After its third retry a message is given up: 247 verification emails are lost, and the test fails. With 128 slots, 691 are lost.

The point is this: a rate limit you don't control is a capacity you must plan under. Put a queue in front of it so a burst waits instead of failing, and size the senders so they can't go faster than the limit.

## What the simulator leaves out

The provider's limit here is a simple per-second bucket; real providers also have daily quotas and warm-up rules for new senders. Bounces, spam filtering and deliverability are not simulated. There is no "resend the email" button, and verification links don't expire. The queue retries with fixed waits (1, 2 and 4 seconds); a real sender would also read the provider's "retry after" header.

## Things to try

- Set the Mailers to a concurrency of 32 on the reference (64 slots) and run the launch test. Count the lost emails.
- Set the queue's Maximum retries to 10 with those 64 slots. Do the retries save every email, and what happens to the p95?
- Set the Mailers back to a concurrency of 8 (16 slots) and run "A normal day". Watch the queue grow.
