# Editorial

## Where the load goes

Most of the 200 requests a second are page views loading the widget script: about 187 a second, the same 40 KB file per site for every visitor. They need no server at all. The questions are the expensive part: about 10 a second from 998 sites, 2 from the busiest site, and half a request a second from the abusive script on a normal day.

A question uses about 400 + 80 = 480 tokens. The account allows 400,000 tokens a minute, about 6,700 a second, so at most about 14 questions a second can reach the model, for all sites together. That is one shared pool. Nothing in the account knows which site a call came from.

The hidden tests push on that pool from two sides. "A script floods one site's widget with made-up questions" multiplies the abusive script by 60, to about 30 questions a second from one site key, random questions that no cache can answer. "The busiest hour: every site gets 1.5 times the visitors" raises every real site at once.

## The reference design

Page views go to a CloudFront CDN in front of an Amazon S3 bucket that holds the script. Questions go through a Redis token bucket Rate Limiter (a Limit of 4 per second and a Burst of 40 per site key) to Go App Servers (2 instances), which read a Redis Cache with Mode "Semantic (near-repeats)" and, on a miss, call a Claude API Model Inference card with its defaults.

It costs about $24,930 per month: about $24,247 for the model's tokens, $489 for the CDN, $140 for the App Servers, $30 for the limiter and $24 for the cache. On a normal day the semantic cache answers most near-repeats, so about 6 questions a second reach the model, about 170,000 tokens a minute, 42% of the limit. The p95 is about 25 ms, because about 94% of the requests are script loads answered by the CDN; there are no errors.

Each change from a default has a reason:
- **The limiter's Limit of 4 per second** is per site key. The busiest real site sends about 2 questions a second at peak and 3 in the busiest hour, so 4 never refuses its visitors; the other sites send a few questions a minute each. A flooding key gets 4 a second, about one tenth of what the model can take.
- **The Burst of 40** lets a real site's short bursts through (ten seconds at the limit) without letting a script spend more than that.
- **The cache's Mode "Semantic (near-repeats)"**: across 1,000 sites there are about 200,000 wordings, and the same question is rarely written the same way twice. In "Exact keys" Mode the same design costs about $57,811, because almost every question goes to the model: over the budget, with about 397,000 tokens a minute on a normal day, right at the limit.

In the flood test the limiter refuses all but 4 of the script's 30 questions a second, and refusing abuse is not an error. The model gets about 10 questions a second, about 290,000 tokens a minute, 72% of the limit, and the test ends with no errors and a p95 of about 44 ms. In the busiest hour about 8 questions a second reach the model, about 236,000 tokens a minute, with no errors.

The cost challenge found no design at 80% of this cost or less: the model's tokens are about 97% of the bill, and the share of questions a cache can answer is set by the traffic.

## Why the first try breaks

A common first try is the same design without the limiter: CDN, App Servers, semantic cache and model. It costs about $24,900 and passes "A normal day" with no errors, because on a normal day the script sends only half a question a second.

When the script floods one site's widget, all 30 of its questions a second reach the App Servers, miss the cache and go to the model. The model is asked for about 22 questions a second, about 625,000 tokens a minute, against a limit of 400,000. The bucket holds a minute's allowance, so the first seconds go through; then calls start getting 429s, and they fail for every site, not only the flooded one. The test ends with about 6.2% of all requests failing (almost all of them questions, since script loads never touch the model) and a p95 of about 1,994 ms, over its 2% limit.

The busiest hour doesn't catch it: 1.5 times the real visitors still fit under the model's limit. The lesson is about one site's traffic, not about the total.

The point is this: when many customers share one provider account, the provider's limit is a shared resource, and your design is the only place that knows which customer a call belongs to. Give each customer key its own allowance in front of the expensive call, sized above your biggest honest customer, so one customer can only spend its own share.

## Trade-offs

- **A tighter limit** of 1 a second with a Burst of 10 still passes every test here, but it refuses about three in ten questions from the busiest site's real visitors: about 0.29% of all requests on a normal day, and 0.57% in the busiest hour. Those are real customers. Size the limit from your largest honest site, then add room.
- **The CDN.** Without it, the clients read the script straight from S3. The simulator still passes, at about $24,637 (S3 requests cost less than CDN requests here), but every script load then takes about 50 ms at S3 instead of about 2 ms at the CDN, and comes from one place: the p95 goes from 25 ms to 155 ms. On a real page the widget would appear later, and every visitor's request would cross the internet to your bucket.
- **A token limit instead of a request limit.** The limiter's Count can be "Tokens (prompt + answer)", which charges each question its tokens. Here all sites ask similar questions, so a request limit is simpler and close enough.

## What the simulator leaves out

The simulator doesn't model answer quality or a site's FAQ content, and it doesn't check that a cached answer belongs to the site that asked: a real semantic cache must keep each site's answers apart (the site key belongs in the cache key). Each site key gets its own bucket of the given size; real products usually sell plans with different allowances. The abusive script is declared by the traffic; in real life you would also look at signs such as the source address or a missing page view before the question. Script loads are counted per request, not per byte. Prices are the registry's teaching prices for a Sonnet-class hosted model.

## Things to try

- Remove the limiter and run the flood test. Watch the errors appear on the questions from every site, not only the flooded one.
- Set the cache's Mode to "Exact keys" and run "A normal day". Compare the model's cost with the budget.
- Set the limiter's Limit to 1 per second and run the busiest hour. Look at which requests are refused.
