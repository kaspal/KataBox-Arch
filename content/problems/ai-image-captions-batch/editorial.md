# Editorial

## Where the load goes

Start with the price of one caption. A photo is about 1,600 prompt tokens and its caption about 60. At the teaching prices ($2 per million input tokens, $10 per million output tokens), that is about $0.0032 for the image and $0.0006 for the caption: about $0.0038 a photo in real time, and the image is more than four fifths of it. A text task has a short prompt and a longer answer; a vision task is the other way round, and the prompt can't be made shorter without making the photo smaller.

Twelve photos a second for a month is about 31 million photos. In real time that is about 31 million × $0.0038 ≈ $118,000 a month, against a budget of $80,000. In batch mode the token price is half: about $59,000.

The provider's limits are not the problem here: 12 photos a second of about 1,660 tokens is about 1,200,000 tokens a minute, under the account's 4,000,000, and the holiday's 24 a second is still under it.

The cap you do have to size is your own Workers. A call takes a little over 2 seconds (1,100 ms to the first token, about 320 ms to read 1,600 prompt tokens, about 600 ms to write 60 tokens at 100 tokens a second), plus the photo read. At 12 photos a second that is about 25 to 30 calls in flight, and twice that during the holiday.

## The reference design

An Airflow Scheduler publishes each new photo to an Amazon SQS Queue with "Maximum retries" at 10, wired to a Dead-Letter Queue. Two Celery Workers with a Concurrency per instance of 32 (64 slots) consume it. Each Worker reads the photo from Amazon S3, calls a Claude API Model Inference card with "API mode" set to "Batch (cheaper, slower)", and writes the caption to a DynamoDB table.

It costs about $60,461 per month, 76% of the budget: $60,163 of tokens, $140 for the Workers, $90 for S3 reads, $37 for SQS, $20 for the Scheduler and $10 for DynamoDB. A normal day has a p95 of about 2.9 s from queued to stored, with no errors and nothing lost. The Workers are about 42% busy.

Each prop changed from its default has a reason:
- **API mode: Batch.** Half the token price, and the photos are marked as work that can wait. This one prop is half the bill.
- **Concurrency per instance: 32.** The default of 8 gives 16 slots for about 27 calls in flight: the Queue grows all run long, and a normal day already misses the deadline (p95 about 62.5 s). With 16, the normal day passes, but the holiday reaches a p95 of about 51.3 s, too close to 60. A Worker slot mostly waits on the model, so more slots per instance cost nothing extra.
- **Maximum retries: 10.** With the default 3, the backoffs add up to a few seconds, much shorter than a 30-second outage: photos fail every try and land in the Dead-Letter Queue, and the outage test fails on them.

"Twice the uploads after a holiday" doubles the photos from 20 seconds in, for 60 seconds. The Workers are about 67% busy and the p95 is about 3.1 s.

"The model provider is down for 30 s" stops the model card from 20 to 50 seconds. Every call in that window fails, and the Queue tries each photo again after a longer and longer backoff. With 10 retries a photo is still in the Queue when the provider comes back, and it is captioned then. The p95 is about 38.1 s, under the 60-second deadline, with no errors, nothing lost and nothing dead-lettered.

For the cost challenge there is no target: the search found nothing cheaper than the reference by a useful margin (its best proof cost 100% of it). Tokens are 99.5% of the bill, and batch mode has already halved them.

## Why the first try breaks

A common first try is the same pipeline with the model in real time, the card's default. It is just as fast (the same p95 of about 2.9 s on a normal day), it never meets a rate limit, and it rides out the outage with the same retries. But it costs about $120,624 per month, 151% of the budget, so every test is Over budget: $120,327 of it is tokens, twice the reference's.

No other change brings it under. The Workers, the Queue and the stores together cost about $300; the tokens are everything else, and the traffic sets how many there are. Only their price can move.

The point is this: when nobody waits for an answer, real time sells you speed you don't use, at full price. Vision work makes the gap large, because every request carries a whole image as its prompt. Mark the work that can wait, send it through the batch API, and size your own Workers for the calls in flight.

## What the simulator leaves out

A real batch API doesn't answer in seconds: you submit a batch and get the results later, within a window the provider sets (often up to 24 hours). In the simulator a batch call takes as long as a real-time one: the delivery window is not simulated as time, and only work marked as able to wait may use batch mode. That is why the scaled deadline of 60 seconds works at all; in a real job, check that the provider's window fits your deadline. Real batch APIs also take requests in files of many photos at once, with limits of their own, which are not simulated. Image tokens are a fixed size here; real providers count them from the image's size. The quality of the captions is not simulated at all, and the monthly cost is the run's rate kept up for a month.

## Things to try

- Switch the model to "Real time" and look at the token bill. Then work out what share of a photo's price is the image.
- Set the Workers' Concurrency per instance back to 8 and run "A normal day's uploads". Compare the calls in flight with the slots.
- Set the Queue's "Maximum retries" to 3 and run the outage test. Look at what reaches the Dead-Letter Queue.
