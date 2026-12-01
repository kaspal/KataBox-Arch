# Editorial

## Where the load goes

A chunk is about 250 + 15 = 265 tokens. In a normal hour, 80 chunks a second are 4,800 requests a minute and about 1.3 million tokens a minute: 60% of the account's request limit and about 21% of its token limit. At 9 a.m. it is three times that: 14,400 requests a minute, 180% of the request limit, and about 3.8 million tokens a minute, still only about 64% of the token limit. Many small calls meet the request limit long before the token limit.

The 9 a.m. peak is not a burst. The provider's bucket holds one minute's allowance, so it absorbs a short spike; a morning of meetings drains it in about a minute and keeps going. And the traffic is steady all day, every day: the shape where your own GPUs are cheapest.

On a GPU, a chunk takes 5 ms plus 250 tokens read at 5,000 a second (about 55 ms) before its first word, and then 15 tokens at 80 × (1 − 0.5 × B ÷ 64) a second, where B is the number of busy slots: about 0.25 s with a light batch, about 0.43 s with a full one. At 9 a.m., 240 chunks a second of about a third of a second each are about 80 chunks in flight (Little's law). Two GPUs hold 128.

## The reference design

The Web client sends chunks to an AWS ALB, which spreads them over a Go App Server card (2 instances). The App Servers call an NVIDIA Triton card with its default 2 Instances (2 GPUs) and Batch slots per GPU at 64, with Model type "Chat (text generation)". It costs about $1,633 per month: $1,468 for the 2 GPUs, $140 for the App Servers and $25 for the ALB.

In a normal hour the GPUs are about 18% busy and the p95 is about 479 ms. At 9 a.m. they are about 59% busy (about 80 of 128 slots, as estimated) and the p95 is about 645 ms, a third of the limit, with no errors. The App Servers are about 61% busy: each holds its slot for the whole call, about 80 calls at once of 2 × 64 = 128 slots.

Why each prop changed: only Model type, from the card's default "Classifier" (one output token) to "Chat (text generation)", because the model writes the transcript token by token. Everything else is the card's default.

Other sizes:
- **One GPU** passes a normal hour (p95 about 540 ms, about 39% busy) and fails 9 a.m.: 240 chunks a second need about 80 slots of its 64, the batch runs full, and the queue overflows. About 87.9% of the chunks fail.
- **Fewer batch slots** cut throughput: at 16 slots per GPU, a full batch makes about 74 chunks a second on two GPUs, less than a normal hour's 80, and even the normal hour fails.

The cost challenge found nothing cheaper that passes: the design is two GPUs at their defaults and a thin App Server tier.

## Why the first try breaks

A common first try sends every chunk to the OpenAI API, with the App Servers at a Concurrency per instance of 256, because each hosted call takes over a second and the App Server waits for it (with the default 64, about 84.1% of the chunks fail at 9 a.m. on the App Servers alone). It costs about $140,725 per month, almost all of it tokens, and passes "A normal hour" with a p95 of about 1,424 ms.

At 9 a.m. it sends 14,400 requests a minute against a limit of 8,000. The bucket's minute of allowance runs out about a minute into the peak, and from then on almost half of the calls get a 429. About 15.2% of the chunks fail over the test, against a limit of 1%. The tokens are not the problem: they stay under two thirds of their limit.

Spreading the calls over a second hosted provider does pass: with the OpenAI API and the Gemini API side by side, each sees 7,200 requests a minute at 9 a.m., and the test passes with a p95 of about 1,368 ms. It costs about $144,153 a month, about 88 times the reference, and every 9 a.m. it runs at 90% of two providers' request limits.

The point is this: a hosted model's limits are counted in requests as well as tokens, and many small calls hit the request limit first. When the volume is steady and high, running the model on your own GPUs removes the limit and the token bill; size the GPUs by the calls in flight at your peak, chunks a second × seconds per chunk, with room to spare.

## What the simulator leaves out

Speech recognition quality is not simulated: the open model, the hosted ones, a full batch and an empty one give the same transcript as far as the simulator is concerned. The simulator gives each hosted card the account's full limits; a real provider counts them for the whole account, so a second key with the same provider would not help, as the statement says. A chunk's audio is counted as input tokens at the card's text prices, a teaching simplification. GPU memory is not simulated (the limit of 64 chunks per GPU comes from the statement), the batch slowdown is a straight line (a modelling choice), and starting GPU servers or loading the model is not simulated. Prices are the registry's teaching figures.

## Things to try

- Run the first try at 9 a.m. and find the second when the 429s start.
- Give the reference's Triton card 1 Instance and run 9 a.m. Compare the chunks in flight with the slots.
- Set Batch slots per GPU to 16 and run "A normal hour". Why does a smaller batch make it slower, not faster?
