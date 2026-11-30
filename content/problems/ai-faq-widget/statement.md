# AI FAQ Widget for 1,000 Sites

## The product

Your company sells a small "Ask us" widget. A customer adds one script tag to their website, and a chat bubble appears on every page; visitors type a question and get an answer written by a hosted language model from that site's own FAQ. About 1,000 sites use it, from small shops to one large retailer. Every site shares your one model account, with one tokens-per-minute limit. If one site eats that limit, the widget breaks on all the others.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 200 requests/s |
| p95 latency | 5,000 ms or less |
| Availability | 99% or more |
| Errors | 1% or less |
| Budget | $36,000 per month |

## The traffic

- **Load the widget script on a page** (93.75%). Every page view on every site loads the widget script and the site's settings: about 40 KB, one file per site, the same for every visitor. The request may pass an edge card and is answered from Object Storage.
- **A visitor asks a question on one of the sites** (5%). Questions from 998 of the sites, each with its own site key. The request may pass an edge card, reaches your App Servers, may read a cache (cache-aside), and on a miss the App Server calls the model and puts the answer in the cache. Across all sites there are about 200,000 distinct wordings, and about 60% of the questions mean the same as an earlier one.
- **A visitor asks a question on the busiest site** (1%). The same route, from the large retailer's site key. At peak it sends about 2 questions a second on its own, and these are real visitors.
- **A script sends made-up questions through one site's widget** (0.25%). The same route, from one more site key. Its questions are random and almost never repeat. These requests are abuse: refusing them is fine.

A question sends about 400 tokens to the model (800 at p95: the question, the instructions and the site's FAQ) and gets about 80 back (160 at p95). Your Model Inference card is the Claude API with its defaults: a Requests per minute limit of 4,000 and a Tokens per minute limit of 400,000. Those limits are your account's tier and you can't raise them (the simulator applies them to every Claude API card; the Inspector shows them read-only). A call over a limit is refused with a 429 and counts as a failed request. The client gives up after 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A script floods one site's widget with made-up questions** and **The busiest hour: every site gets 1.5 times the visitors**. Your design has to pass all three.
