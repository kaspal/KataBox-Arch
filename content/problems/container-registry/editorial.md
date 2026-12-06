# Editorial

## Where the load goes

On a normal day the registry is quiet: 480 chunk pulls, 102 tag lookups and 18 pushes a second. Two Go instances of the registry API handle that with room to spare.

The rollout is a different shape. 3,000 nodes each pull a new image of about 3 GB, 192 chunks of 16 MB, within about 30 seconds: 3,000 × 192 ÷ 30 = 19,200 chunk pulls a second, 40 times the normal rate. Each node also resolves the tag, so tag lookups rise to about 4 times normal. And the requests are nearly identical: almost every node asks for the same 192 chunks (the hidden test makes popularity very steep, Zipf 1.8), and no cache has seen them before, because the image is new (every cache starts empty).

If every pull reaches the registry API, the API holds a slot for each one while S3 answers, about 50 ms or more. 19,200 pulls a second need about 1,000 slots busy at once, and S3 itself has about 1,000 request slots in this model. Capacity is not the issue on a normal day. The rollout is.

## The reference design

The nodes (and CI) talk only to a CDN (CloudFront, at its defaults). Behind it, an AWS ALB leads to the Registry API (Go, 2 instances, the default), which reads and writes chunks in S3 and keeps tags and manifests in PostgreSQL.

A chunk pull is cacheable, so the CDN answers it at the edge when it has a copy. A miss goes through to the API and S3, and the edge keeps a copy when the answer comes back, so every later node gets a hit. The CDN's "Coalesce misses (stampede guard)" is on: nodes that miss the same chunk while the first request is on its way wait for its answer instead of going to the origin too. Tag lookups and pushes are not cacheable: they pass through the CDN to the Load Balancer. Wire the nodes to the CDN alone. If they can also reach the Load Balancer directly, the pulls split between the two paths and half of them skip the edge.

It costs about $2,683 per month: the CDN $1,712 (every request through it costs $1.00 per million in this model, including the tag lookups and pushes it passes on, and it also bills the bytes of the answers it sends, at $0.085 per GB), S3 $546, PostgreSQL $260, the API $140 and the ALB $25. "A normal working day" passes with no errors and a p95 of about 110.7 ms, with the API about 11% busy. The p95 is set by the long tail of rarely pulled chunks, which still go to S3.

"3,000 nodes roll out a new image" runs 30 seconds with the CDN empty at the start. It passes with no errors and a p95 of about 7.8 ms. The first request for each new chunk misses, the nodes that ask for it meanwhile wait for that answer, and the edge keeps a copy; after that, the fleet's pulls are hits. The API is about 18% busy and S3 about 2%.

Only one prop is changed from its default: the stampede guard, for the rollout's herd of identical misses. Chunks are named by their digest and never change, so a cached copy can never be out of date: a TTL of a day or a year would be just as safe. In these short tests the default hour already holds every chunk the rollout needs.

## Why the first try breaks

The obvious first design is the same registry without the CDN: the nodes reach the ALB, the API and S3 directly. It costs about $1,353 per month and passes "A normal working day" with a p95 of about 143.2 ms, the API about 30% busy.

The rollout breaks it. 19,200 pulls a second meet 128 API slots. The API is 100% busy, its queues fill, and about 90.1% of all requests in the test fail, with a p95 of about 670.8 ms. The nodes can't start their containers.

Buying API servers doesn't fix it. With 20 instances (about $2,613 per month) the API keeps up, but S3 becomes the bottleneck: it is 100% busy and about 12.8% of requests still fail. With 40 instances (about $4,013, over the budget) about 10.8% still fail. The registry can't serve the same bytes 3,000 times in 30 seconds from one bucket, however much compute sits in front of it.

The lesson: a rollout is thousands of identical requests for content that never changes. Answer the copies at the edge, and the origin sees each chunk only once.

## What the simulator leaves out

Bandwidth isn't modelled: in real life the 9 TB a rollout moves is what saturates an origin first, and it fills network links even when request slots are free. The simulator also bills the CDN's transfer as if each answer were small, not a 16 MB chunk; real CDNs bill every byte, and in-cluster options (a pull-through cache for each node pool, or nodes sharing layers with each other) avoid that bill. Real rollouts are also staggered by the orchestrator (a rolling update with a surge limit), which spreads the pulls out; this test assumes a deploy that starts everywhere at once. The test's cost line counts the whole storm as if it lasted all month; the budget uses the normal day.

## Things to try

- Wire the nodes to both the CDN and the Load Balancer and run the hidden test. How many pulls still reach the API?
- Remove the CDN and give the API 20 instances. Which card fails now?
- Shorten the CDN's TTL to 10 seconds and run the rollout. Chunks never change: what does a short TTL buy you?
