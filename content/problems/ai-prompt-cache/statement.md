# Prompt Cache

## The product

You run a holiday-rental site. Hosts write their listings in their own language, and when a guest opens a listing in another language, your Translation service asks a hosted language model, the Claude API, to translate it. The prompt is always built the same way: the same fixed instructions, the listing's text and the guest's language. So every guest who opens the same listing in the same language sends the model the same prompt, word for word, and gets the same answer. Hosts edit their listings now and then, and a guest must see the new text within an hour.

Every call to the model costs tokens, and your account has per-minute limits. Your job is to stop paying, and waiting, for answers the model has already given.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 25 requests/s |
| p95 latency | 5,000 ms or less |
| Availability | 99% or more |
| Errors | 1% or less |
| Budget | $270,000 per month |

## The traffic

- **Translate a listing** (95%). The request may pass an edge card, reaches your App Servers, may read a cache (cache-aside), and on a miss the App Server calls the model and puts the answer in the cache. There are about 1,000,000 listing and language pairs, and some are opened much more often than others (a Zipf popularity of 0.7).
- **Translate a featured listing** (5%). The same route, for the 50 listings on the home page, in 8 languages: 400 distinct prompts, each about as popular as the others.

A prompt is about 1,200 tokens (2,200 at p95: the instructions and the listing) and the translation about 120 tokens (220 at p95). A translation is about 2 KB in a cache. Your Model Inference card is the Claude API with its default speeds. Your account allows 3,000 requests a minute and 3,000,000 tokens a minute; you can't raise those limits (the simulator applies them to every Claude API card, and the Inspector shows them, read-only). The guest waits for the translation, so the API mode stays Real time. A call over a limit is refused with a 429 and counts as a failed request. The client gives up after 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **A holiday campaign puts 50 listings on the home page**. Your design has to pass both.
