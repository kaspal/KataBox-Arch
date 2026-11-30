# Editorial

## Where the load goes

2,000 requests a second arrive at peak, and 99.5% of them ask for an image that was drawn once and will never change. If every view reaches an App Server, each one holds a slot for the 30 ms render plus the object storage read, about 50 ms at the median. That is real work, done again and again for an answer that is always the same.

The views are skewed: a popular code is loaded by thousands of people. A campaign makes it far worse. One email with one code lands in a few million inboxes, and for a while one image is most of your traffic.

So the question is not how fast you can render. It is how rarely you need to.

## The reference design

The clients are wired to a CloudFront CDN alone, with a TTL of 604,800 s (7 days, the longest it allows). A code never changes, so there is no reason to let a copy expire sooner. Behind the CDN, an AWS ALB sends misses and new codes to 2 Go App Servers with a service time of 30 ms, which read and write the codes in S3.

On a normal day this costs about $5,885 per month: $5,252 for the CDN, $468 for S3, $140 for the App Servers and $25 for the ALB. The App Servers are about 25% busy. The p95 is about 117 ms: most views are answered at the edge in a few milliseconds, but codes nobody has loaded in a while still miss and pay the render and the read.

"A campaign email goes out" sends 10 times the traffic from 20 s to 40 s, and the popularity sharpens to a Zipf of 1.4, so one code takes most of the views. Those views hit the CDN: the App Servers fall to about 9% busy, and the p95 drops to about 7.2 ms, with no errors.

The CDN is most of the bill, because it charges for every request it answers. That is the trade: you pay per view at the edge so that you never pay for a crowd at the origin. For the cost challenge, the search found nothing under 80% of the reference's cost: the best design it proved came in at 98%.

## Why the first try breaks

A common first try is an AWS ALB in front of 4 Go App Servers with a service time of 30 ms, and S3. Every view is rendered. It costs about $2,525 per month, most of it the S3 reads, and passes "Normal day" with the App Servers about 75% busy and a p95 of about 185 ms.

The campaign breaks it. At 20,000 requests a second, every view still takes a slot for a render and a read, and 4 App Servers have 256 slots. They fill up as soon as the campaign starts, the queues overflow, and about 71.8% of the requests fail, with a p95 of about 921 ms. It does not matter that almost every request asks for the same image: the App Servers draw it again every time.

The point: when something is made once and read many times, keep the finished result, as close to the readers as you can. Then the number of readers stops mattering to the part that makes it.

## What the simulator leaves out

A real CDN has many edge locations, and each one fills on its own; here the CDN is one shared cache with unlimited room. Bandwidth and the image's size are not billed. A real service would often render the PNG once at creation and store it, so the origin only copies a file. The 7-day limit on the TTL is the card's; real CDNs allow longer.

## Things to try

- Wire the clients to both the CDN and the ALB, and run the campaign. Half the views now skip the edge.
- Lower the CDN's TTL to 60 s and compare the App Servers' load and the p95 on a normal day.
- In the first try, raise the App Servers until the campaign passes, and compare the bill with the reference.
