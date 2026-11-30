# Editorial

## Where the load goes

A translation call uses about 1,200 + 120 = 1,320 tokens. At the peak of 25 requests a second, sending every one to the model is 33,000 tokens a second, about 1,980,000 a minute: 66% of the account's 3,000,000. It is also 1,500 requests a minute, half of the 3,000 allowed. So a normal day fits, and every call costs about half a cent (1,200 tokens in at $2 per million, 120 out at $10 per million).

The hidden test, "A holiday campaign puts 50 listings on the home page", runs for 180 s and multiplies the featured listings by 30. They go from 1.25 to 37.5 requests a second, and the whole site from 25 to about 61. Sent to the model, that is about 3,675 requests a minute and 4.85 million tokens a minute: well over both limits.

But the campaign's traffic is the most repetitive there is. 400 prompts (50 listings in 8 languages) are asked about 37 times a second, so each one comes back every 11 s on average. The prompt is built from fixed instructions, the listing and the language, so a repeat is the same text byte for byte, and the model would write the same translation again. An exact-key cache keyed on the prompt answers all of them after the first.

## The reference design

The Web client sends requests to a Go App Server card (its default 2 instances). The App Server reads a Redis Cache with 2 GB of memory and a TTL of 3,600 s, in its default Mode "Exact keys". On a miss it calls a Claude API Model Inference card with its defaults, and the answer fills the cache. 1,000,000 prompts at 2 KB each is about 2 GB, so the cache can hold every pair.

The TTL is the one prop changed, and the statement sets it: a host's edit must reach guests within an hour, so a translation may stay cached for 3,600 s. With the default 300 s the design still passes, but costs about $237,698 a month instead of $186,760: an answer kept for an hour is asked again many more times before it expires, so fewer calls reach the model.

It costs about $186,760 per month: about $186,596 for the model's tokens, $140 for the App Servers and $24 for the Redis. On a normal day the cache answers about a quarter of the everyday translations and nearly every featured one; the rest of the long tail, a million pairs with a gentle Zipf curve, is too spread out to repeat within an hour. The p95 is about 3,471 ms, set by the calls that go to the model, with no errors.

In the campaign the featured translations come almost all from the cache: the model's bill barely moves (about $188,706 a month at that traffic), about 19 calls a second, roughly half the token limit. The p95 drops to about 3,082 ms, because more answers come from the cache, and errors are about 0.02% (the longest answers, past the client's 5 s).

The cost challenge found no cheaper design that passes (no challenge): the best it found after 30 evaluations cost 100% of the reference. The tokens are almost all of the bill, and which prompts repeat is set by the traffic, not by the design.

## Why the first try breaks

A common first try sends every request straight to the model, with no cache. Because every request now holds its App Server slot for the whole model call, it is often given 4 App Servers instead of 2. It costs about $251,609 a month, under the budget, and passes "A normal day" with a p95 of about 3,611 ms and no errors.

In the campaign every featured view becomes a model call: about 61 calls a second, over both per-minute limits. The token bucket holds one minute's allowance, so the first minute and a half still goes through on what was saved; once it is empty, about a third of the calls get a 429. The test ends with about 20.8% errors, against a limit of 2%. With the default 2 App Servers it is worse (about 57% errors): every call waits about 2.5 s on the model, so the App Servers' 128 slots fill up as well.

The point is this: when the prompts repeat word for word, the model's answers repeat too. Keep them in an exact cache, keyed on the prompt, and a burst of identical requests costs one call per prompt instead of one per guest, both on the bill and against the account's limits.

## What the simulator leaves out

The simulator models hit rates, token limits and token cost, not the translations themselves. A model can word the same translation differently on a second call; caching the first answer makes guests see one consistent text, which is usually what you want. Edits are not simulated: the TTL stands for how stale a translation may get, and an edit doesn't remove the old copy. Providers' own prompt caching, which bills a repeated prompt prefix at a lower price, is not modelled; here a cached answer skips the model entirely. Latency is counted to the last token; streaming is not simulated. Prices are the registry's teaching prices for a Sonnet-class hosted model. The card accepts any rate limit you type, which is why the problem fixes them.

## Things to try

- Set the reference's TTL back to 300 s and compare the monthly cost.
- Remove the cache from the reference and run the hidden test with 2 and then 4 App Servers. Which errors are 429s, and which are full App Servers?
- Multiply 61 requests a second by 1,320 tokens and 60 s, and compare it with the 3,000,000 tokens a minute.
