# Editorial

## Where the load goes

A short text is about 150 + 30 = 180 tokens; a description about 1,500 + 1,500 = 3,000. At the peak of 20 requests a second, 19.4 are texts and 0.6 are descriptions. Sent straight to the model, that is about 3,500 tokens a second for the texts and 1,800 for the descriptions: about 318,000 tokens a minute, 71% of the 450,000 your account allows. A normal day fits. A sale at four times the traffic is about 1.27 million tokens a minute, close to three times the limit, and a catalogue import at eight times the descriptions adds about 860,000 tokens a minute of descriptions alone.

The two kinds of work need two different fixes. The texts repeat word for word: the same title is shown to thousands of buyers in the same language, and its translation never changes. A cache in front of the model answers a repeat without a call. The descriptions don't repeat, but nobody waits for them, and the batch API has no per-minute limit at all.

## The reference design

The Web client sends requests to a Go App Server card (2 instances). For a text, the App Server reads a Redis Cache with 2 GB of memory and a TTL of 86,400 s (a day), and on a miss calls a Claude API card in Real time and puts the answer in the cache. 500,000 translations of 1 KB fit in 2 GB. For a description, the App Server publishes to an Amazon SQS Queue; Celery Workers (2 instances, Concurrency per instance 64) take it and call a second Claude API card with "API mode" set to "Batch (cheaper, slower)".

It costs about $26,934 per month: about $19,866 for the batch card's tokens, $6,761 for the real-time card's, $140 for the App Servers, $140 for the Workers, $24 for the Redis and $2 for the Queue. Comparing the real-time card's bill with a design that sends every text to the model ($31,945 of text tokens) gives the share the cache answers: about four texts in five. On a normal day the p95 is about 1,736 ms, set by the texts that miss the cache, with no errors.

In the sale, about four times as many texts arrive, and still only about one in five reaches the model: roughly 175,000 tokens a minute, 39% of the limit. The p95 is about 1,635 ms, with no errors. In the import, 4.8 descriptions a second go to the batch card, which has no per-minute limit. Each takes about 17 s, so about 80 are in flight at once, and the Workers are about 63% busy. The p95 is about 21.5 s (here the descriptions are a fifth of the requests, so they set it), with no errors and nothing lost.

Why each prop changed:
- **TTL 86,400 s.** A translation doesn't go out of date, so there is no reason to throw it away after the default 300 s. With the default TTL, a text has to be requested again within 5 minutes to hit, and the cache answers only about three texts in five: the design still passes, but costs about $32,216 a month.
- **"API mode" Batch on the second card.** Half the token price and no per-minute limit, for work that can wait hours. A batch call for a text would fail: a buyer is waiting for it.
- **Concurrency per instance 64.** A Worker holds its slot for the whole call, about 17 s for a description, so the default 8 slots per instance would queue the import. 64 is within what a worker's slots can be raised for free.

The cost challenge found no cheaper design that passes (its best was 99% of the reference): almost the whole bill is tokens, the cache already answers what repeats, and the descriptions are already at the batch price.

## Why the first try breaks

A common first try sends everything to one Claude API card in real time: the App Server calls it for every text, and the Workers call it for every description. It costs about $71,547 per month and passes "A normal day" with a p95 of about 1,879 ms: 318,000 tokens a minute fit under 450,000.

The sale breaks it. At about 1.27 million tokens a minute, the token bucket (one minute's allowance) runs out within the first minute of the sale, and from then on most calls get a 429. About 30.1% of the requests fail, and about 196 descriptions are lost after their retries. The import breaks it too: the descriptions alone pass the limit, the Workers' calls get 429s, and about 353 descriptions are lost.

Each fix alone is not enough:
- **The cache without the batch API** (descriptions on the real-time card) passes the sale and fails the import: about 215 descriptions are lost.
- **The batch API without the cache** passes the import and fails the sale with about 21.5% errors: four times the texts, every one sent to the model, is about 840,000 tokens a minute.

The point is this: in front of a hosted model, every repeated request you answer from a cache is tokens you don't spend and limit you keep, and when an answer never changes, keep it as long as you can. Work that can wait doesn't belong on the real-time limit at all.

## What the simulator leaves out

Translation quality is not simulated, and neither is a glossary change that would make old translations wrong (here a translation never goes out of date). The batch API's delivery window is not simulated as time: a batch call takes as long as a real-time one, and a batch call for a request someone is waiting on fails instead. Redis persistence is not simulated, so a cache that restarts comes back empty. Prices are the registry's teaching prices for a Sonnet-class hosted model, and the card accepts any limit you type, which is why the problem fixes them.

## Things to try

- Set the reference's TTL back to 300 s and run "A normal day". Compare the real-time card's cost.
- Point the Workers at the real-time card and run the import test. Watch when the 429s start.
- Remove the cache and run the sale. Work out the tokens a minute from 180 tokens × 77.6 texts a second.
