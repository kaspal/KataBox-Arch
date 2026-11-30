# Editorial

## Where the load goes

Each webhook needs one model call and one call to the Git host. The model call is the long one: about 1.1 s before the first token, about 0.8 s to read 4,000 tokens of prompt and about 0.8 s to write 80 tokens. On a normal day the p95 to completion is under 5 s, well inside the Git host's 10 s.

The limit that matters is tokens, not requests. 3 reviews a second is 180 a minute, under 10% of the 2,000 requests a minute. But each review spends about 4,080 tokens, so the account spends about 734,000 tokens a minute: 61% of the 1,200,000 allowed.

The two hidden tests break the "about 3 s" assumption:

- **"The provider cuts your token limit"**: from second 20 to second 80, the account's token limit drops to 200,000 a minute, about 0.8 reviews a second. Once the minute's allowance is spent, most calls are refused with a 429.
- **"The model API slows down"**: from second 20 to second 60, every model call takes 8 s longer, so a review takes about 11 s.

## The reference design

An AWS ALB sends the webhooks to 2 Go App Servers. Each one publishes the webhook to an Amazon SQS Queue and answers the Git host at once: the delivery succeeds in milliseconds, whatever the model is doing. 2 Celery Workers consume the queue, call one Claude API card (Model type Chat) and post the review to the Git host. The queue has a Dead-Letter Queue, so a review that keeps failing is kept instead of lost; the test counts it all the same.

Two props change from their defaults:

- **Maximum retries 10 on the queue** (default 3). A failed message comes back after 1, 2, 4, 8, 16 and then 32 seconds. With 3 retries a message gives up about 7 seconds after its first failure, long before a one-minute cut ends. With 10 it keeps trying for about three minutes. With the default 3, the same design fails the token-cut test: its reviews end up in the Dead-Letter Queue.
- **Concurrency per instance 32 on the Workers** (default 8). During the slowdown a review holds its slot for about 12 s, so 3 a second need about 36 slots. The default 16 slots would finish only about 16 ÷ 12 ≈ 1.3 reviews a second. A worker slot mostly waits on the model, so the extra slots don't change the Workers' price.

It costs about $82,262 per month. The model's tokens are $81,946 of it; the App Servers and the Workers are $140 each, the ALB $25 and SQS about $10. On a normal day the p95 to completion is about 4,580 ms, the Workers are about 16% busy, and there are no errors.

When the provider cuts the limit, the Workers keep pulling reviews, and the refused ones go back to the queue to wait their turn. Reviews arrive late but all arrive: a p95 to completion of about 66 s (at most about 67 s over 20 seeds, under the test's 180 s), with no errors, none lost and none dead-lettered. When the model slows down, the Workers carry more reviews at once (about 27% busy over the run) and the p95 to completion is about 12.1 s, with no errors.

For the cost challenge, the proof search found nothing cheaper than the reference: almost all of the bill is tokens, and every design spends the same tokens. This problem has no cost challenge.

## Why the first try breaks

The first try is a webhook handler that does the whole review before it answers: the same ALB and 2 Go App Servers, calling the Claude API card and then the Git host. It costs about $82,111 and passes a normal day: its p95 is about 4,316 ms, under the Git host's 10 s, with no errors.

When the provider cuts the limit, every refused model call fails the webhook, and nobody tries again: about 23.7% of the pull requests get no review. When the model slows down, a review takes about 11 s, past the Git host's 10 s, and the Git host gives up on about 32.8% of the deliveries over the run. The model answers later, but there is no one left to answer to.

The point is this: a webhook is a request from someone else's system, with their timeout and their retry policy. Accept it, store it and answer at once; do the slow, rate-limited work from a queue, with retries that last longer than the provider's bad minute.

## What the simulator leaves out

The review's quality is not judged. Real Git hosts sign their webhooks and send each pull request update as a separate event; here every webhook is one review, there is no deduplication of quick successive pushes, and no check that a newer commit made an older review obsolete. The Git host's API has no rate limit here. Token counts are drawn from the stated averages; real diffs vary much more, and very large ones are usually split or trimmed. A provider's lowered tier is modelled as a cut in the token limit for one minute.

## Things to try

- Set the queue's Maximum retries back to 3 and run "The provider cuts your token limit". Where do the reviews go?
- Set the Workers back to 8 slots each and run "The model API slows down". How long does the backlog take to clear?
- In the first try, raise the Client's Timeout to 60,000 ms and run the slowdown again. Then ask whether the Git host would let you do that.
