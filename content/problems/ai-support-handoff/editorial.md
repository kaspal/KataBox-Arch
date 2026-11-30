# Editorial

## Where the load goes

Nine messages in ten are ordinary chat: the App Server calls the model and returns the answer, in about 2 to 3 seconds. The model is the bill: about 10 calls a second of about 660 tokens.

The tenth message is the hand-off. It has two parts with very different owners. The summary comes from your model, and the customer sees its result. The ticket goes to someone else's system, the helpdesk, and the customer doesn't need to see anything from it except that it will exist. That is the whole problem: if the reply to the customer waits for the helpdesk, every helpdesk hiccup becomes a failure in your chat.

The hidden tests are those hiccups. "The helpdesk's API slows to 20 s a call for a minute" adds 20 s to every helpdesk call from second 20 to second 80 of a 150 s test. "The helpdesk is down for 45 s" makes every call fail from second 20 to 65. Neither touches the model.

## The reference design

The Web client sends messages to Go App Servers (2 instances), which call a Claude API Model Inference card with its defaults. For a hand-off, the App Server writes the summary with the model, publishes the ticket to an Amazon SQS Queue with Maximum retries 10, and answers the customer. A Celery Worker with its defaults (2 instances, 8 concurrent tasks each) consumes the Queue and calls the helpdesk, drawn as a Third-Party API card with Provider "helpdesk".

It costs about $53,624 per month: $53,341 for the model's tokens, $140 for the App Servers, $140 for the Workers and $3 for the Queue. On a normal day the p95 is about 2.6 s, set by the model, with no errors and no lost tickets.

When the helpdesk slows to 20 s a call, the customer doesn't notice: the reply was sent when the ticket reached the Queue. The Workers do notice. A hand-off arrives about once a second and now holds a Worker slot for 20 s, so during that minute the hand-offs need about 20 slots and the Workers have 16: they are full, and the tickets wait on the Queue. Over the whole test the Workers are about 39% busy instead of 3%. The tickets open late, but they all open. The test ends with a p95 of about 2.7 s, 0.07% errors (a chat reply now and then runs past the client's 5 s, as on any day) and no lost tickets.

When the helpdesk is down, every Worker call fails and the Queue hands the ticket out again later, backing off between tries. **Maximum retries 10** is the one prop changed from its default, and the outage decides it. With the default 3, a ticket that arrives early in the 45 s outage uses up its tries before the helpdesk is back: 27 tickets are lost. With 5, 10 are lost; with 6, none. 10 leaves room for an outage somewhat longer than this one. The test ends with no errors and no lost tickets.

The cost challenge found no design at 80% of this cost or less: the model's tokens are over 99% of the bill.

## Why the first try breaks

A common first try has the App Server call the helpdesk itself, right after the summary, and answer the customer when the ticket number comes back. It costs about $53,481 and passes "A normal day": the helpdesk answers in about 250 ms, so the hand-off is only a little slower than a chat message.

When the helpdesk slows to 20 s, every hand-off in that minute waits for it, and the client gives up after 5 s. About one request a second fails for a minute, and the test ends with about 2.9% errors, over the 1% limit. Worse than the number: the customer saw an error after asking for a person, and the App Server's work was wasted.

When the helpdesk is down, every hand-off in those 45 s fails at once: about 3.1% errors. Nothing retries them, because the request that would retry is a customer's chat message that has already failed.

The point is this: when a step calls a system you don't run and the user doesn't need its answer, don't make the user wait for it. Put it on a queue, answer right away, and let a worker do the call with retries sized for the outages that system really has.

## Trade-offs

- **The customer gets no ticket number.** With the Queue, the reply can only promise that a person will answer. If customers need the number, generate your own reference before publishing and attach it to the helpdesk ticket when it is created.
- **Workers against a slow API.** More Workers don't make a slow helpdesk faster; they only let more calls wait at once. Here the 16 slots fall a little behind during the slow minute and catch up after it, which is fine for a ticket that may take minutes. If hand-offs grew, the 15 calls a second the helpdesk accepts would become the limit, and a Queue is also what lets you stay under it.
- **A Dead-Letter Queue** would keep tickets that run out of retries instead of losing them. The test doesn't need one with 10 retries, and it limits dead-lettered tickets to zero anyway: a ticket in a DLQ is still a customer nobody called back.

## What the simulator leaves out

The simulator doesn't check that a ticket is opened only once. A real Worker that times out after the helpdesk created the ticket would create it again on the retry; send an idempotency key (your own reference) with every create call. The summary's quality, the agents' own queue and the email to the customer are not simulated. The helpdesk's slowdown and outage are declared by the tests; a real helpdesk can also return errors for some calls and not others. Prices are the registry's teaching prices for a Sonnet-class hosted model; the helpdesk's own subscription is not billed.

## Things to try

- Remove the Queue and wire the App Server straight to the helpdesk, then run the slow helpdesk test. Watch which requests fail.
- Set the Queue's Maximum retries back to 3 and run the outage test. Count the lost tickets.
- Give the Workers 1 instance with a Concurrency per instance of 4, and run the slow helpdesk test. See how long the tickets take to open now.
