# Editorial

## Where the load goes

On a normal evening, 2,910 chunk downloads and 90 update checks arrive each second. The update checks are easy: a Go App Server and PostgreSQL barely notice them.

The chunks are the problem, and not because of their number. Each one is 8 MB, so a normal evening already sends about 23 GB a second, and patch day ("Patch day" runs the chunk downloads at 20 times the normal rate, 58,200 a second, and the update checks at 4 times) sends almost 4 Tbps. No origin sends that. The design only works if the edge sends nearly every chunk and object storage sends each chunk to the edge rarely.

Object storage has its own limit in this model: an S3 card serves about 1,000 reads at once, each about 50 ms at the median. In the patch-day test it is 99% busy at about 16,700 reads a second. So the number that decides the design is how many chunk requests miss the CDN.

## The reference design

The launchers talk only to a CDN (CloudFront) whose TTL is a week (604,800 s, the longest the card allows). Chunks come from S3 behind it. Update checks are not cacheable, so the CDN passes them on to an AWS ALB, the Update API (Go, its default 2 instances) and PostgreSQL, which holds the manifests.

It costs about $9,133 per month: the CDN $8,549 (every request through it costs $1.00 per million in this model, the update checks included, and it also bills $0.085 per GB of the answers it sends), PostgreSQL $260, the Update API $140, S3 $159 and the ALB $25. "A normal evening" passes with no errors and a p95 of about 27.1 ms. About 5% of the chunk requests still miss, about 150 reads a second, and S3 is about 1% busy: those are the chunks of old builds that almost nobody downloads, which the CDN has never been asked for.

"Patch day" runs 120 seconds at 20 times the downloads. It passes with no errors and a p95 of about 25.6 ms. S3 is about 19% busy: the misses grow with the traffic, but stay near 5% of it.

Why a week: a chunk is named by a hash of its bytes, so it can never change under its name. A cached copy is never wrong, however old. A fix doesn't need the CDN to forget anything: the new build's manifest names new chunks, and manifests come from the Update API, which the CDN doesn't cache. A long TTL lets a chunk that is asked for once an hour still be at the edge the next time. In these short tests the default TTL of an hour gives the same result; it is the short ones that fail.

## Why the first try breaks

A common first try has the same cards, but sets the CDN's TTL to 60 seconds, so that "a fix reaches players within a minute". It passes "A normal evening" with a p95 of about 110.7 ms and no errors, and costs about $10,519 per month: more than the reference, because S3 now bills about half of the chunk requests, about 1,470 reads a second ($1,545), and is about 9% busy.

A one-minute TTL turns the CDN into a pass-through for the long tail. Any chunk that isn't asked for at least once a minute has expired before its next request, so that request goes to S3. With 2,000,000 chunks, that is most of them.

On patch day this breaks it. The popular chunks still hit, and about 29% of the downloads miss, about 16,700 reads a second: S3 is 99% busy, its queues fill, and it drops reads. About 2.598% of the requests fail, against a limit of 0.1%, and the p95 rises to about 322.4 ms. Players see their downloads stall.

The point: a CDN only protects the origin from the copies it still holds. Content that never changes under its name should be cached as long as possible, and freshness belongs to the small, uncached manifest that names it. A TTL of 300 seconds still passes, with little to spare (about 0.058% errors and S3 about 86% busy); a TTL of 60 does not.

## What the simulator leaves out

Bandwidth isn't modelled: a chunk costs one request, whatever its 8 MB, and the CDN bills the transfer of a small response, not of 8 MB. In real life the bytes are what an origin runs out of first, and the CDN's bill is mostly data transfer. The CDN is one cache here; a real one has hundreds of points of presence, each with its own copy, and usually an origin shield (one middle tier) so that the origin sees one miss per chunk instead of one per location. Real launchers also download several chunks at once and resume after a failure, and many stores spread a patch over peer-to-peer or ISP caches.

## Things to try

- Run "Patch day" on the reference with the TTL at an hour, then 300 seconds, then 60 seconds. Where does S3 run out?
- Remove the CDN and wire the launchers straight to S3. Which test fails, and by how much?
- Compare the S3 line of the bill at a TTL of a week and of a minute on "A normal evening". Which design is cheaper?
