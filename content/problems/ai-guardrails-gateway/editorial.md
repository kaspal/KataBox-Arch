# Editorial

## Where the load goes

At the peak, 960 requests a second open a conversation: the App Server reads DynamoDB and answers in a few milliseconds. 40 a second send a message: the App Server calls the classifier (about 5 ms to start, 400 tokens read at 5,000 a second and one label, about 0.1 s), then the Claude API (1.1 s to the first token, then 50 tokens at 100 a second, about 1.7 s; a long answer of 100 tokens takes about 2.3 s). The App Server holds a slot for all of it.

So the messages, 4% of the traffic, hold most of the slots: 40 × 1.8 s is about 72 slots in use, against 128 on 2 Go App Servers (64 each). The conversations need about 10.

The hidden test, "The safety classifier slows to a crawl", adds 4,000 ms to every check on the Triton card from 30 s to 70 s of a 120 s run. A message now waits about 4.1 s for its check and then 1.7 s for the model, more than the client's 5 s. Every message in those 40 s fails whatever the design does: the rule says an unchecked message is refused. That is about 1.3% of the run, and the test allows 3%. The question is what else fails with them.

## The reference design

Kong as the API gateway, 2 Go App Servers, a NVIDIA Triton Model Inference card with Model type Classifier (its default 2 instances), a Claude API card and a DynamoDB conversations table, all with their defaults. Two props change on the App Server:

- **Call timeout 3,000 ms.** The App Server gives up on any call that takes longer. The timeout is per App Server, not per dependency, so it must sit above the slowest healthy call: a long answer from the model takes about 2.3 s. At 2,500 ms the design still passes, but it cuts off the longest healthy answers (about 0.04% errors on a normal day instead of 0.003%).
- **Circuit breaker at errors 50%.** Once at least 20 calls to the classifier in the last 10 s have failed at that share, the breaker opens for 30 s (the default "Breaker open for") and every check fails at once, without a call. The message is refused in a few milliseconds, as the rule wants, and its slot is free again.

It costs about $157,585 per month: about $152,911 for the model's tokens, $2,750 for Kong (mostly per request), $1,468 for the two Triton GPUs, $316 for DynamoDB and $140 for the App Servers. A normal day has a p95 of about 32 ms (the conversations are 96% of the traffic) and almost no errors.

In the hidden test the first checks hang for 3 s and fail; within about a second of that the breaker has seen enough failures and opens. From then on messages are refused at once, and the conversations never wait. The breaker closes after 30 s while the classifier is still slow, trips again after another 3 s, and stays open past the end of the slowdown. The test ends with about 1.35% errors, all of them messages, and a p95 of about 96 ms.

For the cost challenge there is no target: the search found nothing under 80% of the reference's cost (its best was 99%). The tokens are almost the whole bill, and the classifier is required.

## Why the first try breaks

A common first try is the same design without a call timeout or a breaker. It costs the same and passes "A normal day" with the same p95 of about 32 ms.

When the classifier slows down, each message holds its slot until the client gives up at 5 s, not 1.8 s: 40 messages a second × 5 s is about 200 slots, and there are 128. The slots fill with messages that are already lost, and the conversations queue behind them, then are dropped. The test ends with about 7.8% errors and a p95 of about 1,735 ms. A slow guardrail took down the part of the product that never calls it.

Each half of the fix alone falls short. With only the 3,000 ms timeout, each message still holds its slot for 3 s, about 120 slots, and the conversations still wait: a p95 of about 1,191 ms. With only the breaker, a call never fails before the client gives up, so the breaker learns too late: about 3.3% errors. More App Servers hide it, at a price that grows with the traffic: 3 still fail (a p95 of about 939 ms); 4, twice the slots, pass this test, because 256 slots can hold 40 messages a second for 5 s each. A timeout and a breaker cost nothing and don't depend on how busy the hour is.

The point is this: a check that must fail closed must also fail fast. Refusing the request is the safe answer; waiting for a dependency that isn't answering only spreads the outage to everything that shares its servers.

## What the simulator leaves out

The classifier's accuracy is not simulated: nothing here measures unsafe messages let through or personal data missed, and the masking itself is free. The circuit breaker has no half-open probes: after its open time it closes and counts afresh, so a still-slow classifier trips it again within a few calls. A call timeout applies to every call an App Server makes; real clients can set one per dependency. Calls the App Server gave up on still run on the classifier, unwanted. The model's answer is counted to its last token; streaming is not simulated. Prices are the registry's teaching prices.

## Things to try

- Remove the breaker from the reference and run the hidden test. Then put it back and remove the timeout instead.
- Set the reference's Call timeout to 1,000 ms and run "A normal day". Which calls does it cut off?
- Give the first try 4 App Servers and run the hidden test. Then work out the slots it would need if messages were 8% of the traffic.
