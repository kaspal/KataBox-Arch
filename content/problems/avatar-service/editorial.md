# Editorial

## Where the load goes

At peak, 5,940 avatar reads arrive each second and only 60 uploads. The uploads are the easy part: each one is a 1 MB write and a resize job, and a queue lets a few Workers handle them at their own pace.

The reads are the real load. They are tiny, they repeat constantly, and each one is the same answer for everybody until the owner uploads a new picture. Object storage can serve them, but in this model an S3 card has about 1,000 request slots, and each read holds one for about 50 ms or more. On a normal day the reads alone keep S3 about 36% busy, so it tops out near 16,500 reads a second. That is plenty for a normal day and not enough for a morning that brings 3.5 times the reads.

## The reference design

The Client sends avatar reads to a CDN (CloudFront, left at its defaults) whose origin is S3. Most reads are answered at the edge in a few milliseconds. A miss goes to S3, and the edge keeps a copy when S3 answers, so the next viewer of that avatar gets a hit. Uploads take their own path: a Load Balancer (AWS ALB), a Go Upload API with its 2 default instances, the original written to S3, and a job published to an SQS Queue. Four Celery Resizer instances at the default concurrency of 8 take the jobs; their service time is set to 150 ms because cropping and resizing a 1 MB photo is slower than the Worker's default 100 ms task. They are about 44% busy on a normal day.

The design costs about $19,723 per month. Most of it is the CDN, about $16,939: every read is a CDN request at $1.00 per million in this model, and the CDN also bills the bytes it sends, at $0.085 per GB. S3 drops to about $2,154: the uploads and the reads the CDN misses. The p95 is about 61 ms.

Why 61 ms and not 5? The CDN can't hit what nobody has asked for lately. With 10 million avatars, a long tail of them is seen only now and then, and those reads still go to S3. S3 is about 4% busy instead of 36%, so roughly one read in nine still reaches it, enough to put the p95 on S3's latency. That is fine: the target is 200 ms, and what matters is that S3 no longer carries the popular avatars.

"Morning rush" sends 3.5 times the traffic for 20 seconds, from 20 seconds in. A CDN has no slot limit in this model, so the popular avatars cost the origin nothing more; S3 rises to about 8% busy, and the p95 stays near 62 ms with no errors. "A new CDN starts empty" runs the normal day with the CDN cold. Every first read of an avatar misses, S3 is about 10% busy while the edge fills, and the p95 is about 98 ms, still under the target.

The CDN's TTL stays at the default hour. Avatars never change in place: a new upload is saved under a new file name and the app links to it, so a cached copy is never out of date. In these 60-second tests a longer TTL changes nothing you can measure.

## Why the first try breaks

A common first try wires the Client straight to S3 for avatars, with the same upload path. It costs only about $9,786 per month, because an S3 read costs $0.40 per million against the CDN's $1.00; the bytes cost about the same from either ($0.09 per GB from S3, $0.085 from CloudFront). It passes "Normal day" with a p95 of about 140 ms, and the cold-CDN test the same way, since it has no CDN to warm.

The morning rush breaks it. About 20,800 reads a second arrive at S3, more than its 16,500 or so. Its slots fill, its queue fills behind them, and S3 starts dropping reads: about 12.8% of all requests in the test fail, and the p95 reaches about 356 ms. Every page shows broken pictures for as long as the rush lasts.

The lesson: a small file read on every page is a perfect fit for the edge. The CDN answers the repeats, so object storage only sees first reads and the long tail, and a rush of readers no longer reaches it.

## What the simulator leaves out

Data transfer is billed at list prices: $0.085 per GB sent from CloudFront, $0.09 per GB read straight from S3. Real CDNs sell large volumes of transfer at a discount, which tilts the cost further toward the reference. Browser caching isn't modelled either: real apps keep avatars on the device, which removes many reads before they reach the CDN at all.

## Things to try

- Wire the Client to both the CDN and S3, and watch the reads split: half of them skip the edge, and the rush hurts again.
- Run the naive design with the traffic at 2.5 times and find where S3 starts to drop reads.
- Put the CDN in front of the Upload API as well. Uploads aren't cacheable, so they pass through to the Load Balancer: the CDN can be the single front door.
