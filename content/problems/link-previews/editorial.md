# Editorial

## Where the slots go

1,000 links a second are posted at peak. An App Server holds one slot for each fetch until the site answers. The sites answer in about 200 ms at the median, but the slow tail pulls the average up, so if every post fetched its site, a few hundred slots would be busy at any moment. A Go App Server has 64 slots.

When the sites hang, each fetch takes about 4 seconds longer. If every post still fetched its site, about 4,000 slots would be busy at once. No App Server tier in this budget has that many, and once the slots are full, every request waits in line or is dropped, including the ones that never needed a site.

So two numbers matter: how many posts reach a site at all, and how long each one is allowed to hold a slot.

## The reference design

An AWS ALB sends the posts to 4 Go App Servers with a call timeout of 600 ms. They read previews cache-aside from a Redis Cache of 2 GB (the default) with a TTL of 3,600 s. On a miss, the App Server fetches the site, and the answer fills the cache. This costs about $329 per month: $280 for the App Servers, $25 for the ALB and $24 for Redis.

The cache does most of the work. Popular links are posted over and over, so most posts are answered from Redis and never leave your servers. 2 GB holds about a million previews of 2 KB, half of the 2 million links, and the half it can't hold are the rarely posted ones. The TTL is raised from the default 300 s to 3,600 s because the statement says a preview an hour old is fine: a longer TTL means fewer fetches. With a TTL of 300 s the design still passes, but the p95 of a busy afternoon goes from about 149 ms to about 356 ms, because more posts miss.

The call timeout is what protects the App Servers. A fetch that takes longer than 600 ms is abandoned: the slot is freed and the message is shown with a plain link. That is not an error, because the preview is optional. 600 ms is well above the sites' median of 200 ms, so on a normal day only the slowest tail of fetches is cut.

On "A busy afternoon" the p95 is about 148.9 ms with no errors, and the App Servers are about 10% busy. "Linked sites hang for 30 s" adds 4 seconds to every site call from 20 seconds in, for 30 seconds. The misses now all end at the 600 ms timeout, without a preview. The p95 is about 328.9 ms, with no errors, and the App Servers are about 15% busy.

For the cost challenge, a proof design comes in at 31% of the reference's cost, under the 50% target. It keeps the same shape, the call timeout and the TTL, with 1 App Server and a 0.5 GB cache. With the cache and the timeout in place, very little work is left for the App Servers; the reference's 4 leave headroom for a busier afternoon than the stated peak.

## Why the first try breaks

A common first try sends every post straight to the site: an AWS ALB and 6 Go App Servers, with no cache and no call timeout. It costs about $445 and passes "A busy afternoon", but only just: the p95 is about 834 ms against the limit of 1,000 ms, and the App Servers are about 76% busy, all of it waiting on sites.

"Linked sites hang for 30 s" breaks it. Every post now holds a slot for more than 4 seconds, the 384 slots fill, and new posts are dropped. About 44.9% of the requests fail, and the p95 is about 4,231 ms. Most of the failed posts would have been fine without a preview; they failed because they waited behind a site that wasn't answering.

Each fix alone is not enough:
- Adding the cache to the reference but no call timeout fails too: about 3.85% errors and a p95 of about 2,074 ms during the hang. The cache cuts the fetches, but each remaining one still holds its slot for over 4 seconds.
- A call timeout without a cache passes the hang only with about 14 App Servers, and that costs about $1,005, twice the budget.

The point is this: a call to someone else's server holds your capacity for as long as they choose to take. Cache what you already fetched, so few calls go out, and put a deadline on the calls that do, so a slow site costs you a preview, not your servers.

## What the simulator leaves out

All linked sites are one provider here, so "the sites hang" slows every site at once; in real life one slow site is more common, and it hurts the same way when its link is popular. Real unfurlers also limit the page size they download, follow redirects, and keep a short negative cache for sites that failed, so they don't retry a dead site on every post. Serving an expired preview when a fetch fails is possible too (a cache's "Serve stale on error for"), but here a missing preview is already acceptable, so the test can't tell the difference. Fetching pages has no price in the simulator.

## Things to try

- Remove the call timeout from the reference and run "Linked sites hang for 30 s". Watch how busy the App Servers get.
- Set the cache's TTL back to 300 s and run "A busy afternoon". Compare the p95 with a TTL of 3,600 s.
- Remove the cache and raise the App Servers until the hang passes. Compare the cost with the budget.
