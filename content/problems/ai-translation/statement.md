# Translation Service

## The product

You run an online marketplace that sells in twelve languages. Sellers write their listings in their own language, and a hosted language model, the Claude API, translates them for buyers. There are two kinds of work. Short texts (a listing's title, a button, a category name) are translated when a page needs them, while the buyer waits. A new listing's full description is translated when the seller publishes it; it can go live in the other languages a few hours later. The same short texts are shown to many buyers, and a title translated into Spanish today is still the right Spanish title next week.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 20 requests/s |
| p95 latency | 4,000 ms or less |
| Availability | 99% or more |
| Errors | 1% or less |
| Lost descriptions | none |
| Budget | $80,000 per month |

## The traffic

- **Show a title or a button in the buyer's language** (97%). The request may pass an edge card, reaches your App Servers, may read a cache (cache-aside), and on a miss the App Server calls the model and puts the answer in the cache. There are about 500,000 distinct texts (each text in each language), and a few are shown far more often than the rest (a Zipf popularity of 1.1). A text sends about 150 tokens to the model (300 at p95: the text, the instructions and the shop's glossary) and gets about 30 back (60 at p95). A translation is about 1 KB.
- **Translate a new listing's description** (3%). The App Server publishes it to a Queue, and a Worker takes it and calls a Model Inference card. A description sends about 1,500 tokens (3,000 at p95) and gets about as many back. It is measured from publishing until it is translated. When a call fails, the Queue tries again a few times and then gives up: the description is lost.

Your account with the Claude API allows 10,000 requests and 450,000 tokens a minute in real time. Those limits are your account's tier and you can't raise them (the simulator applies them to every Claude API card; the Inspector shows them, read-only). A call over a limit is refused with a 429. A card's "API mode" can be "Batch (cheaper, slower)": half the token price and no per-minute limits, but the answers come back hours later, so it is only for work nobody is waiting on. The client gives up after 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A big sale: four times the traffic for 2 minutes** and **A big seller imports a catalogue: eight times the new listings**. The import test measures descriptions until they are translated, so it allows a p95 of 60 s. Your design has to pass all three.
