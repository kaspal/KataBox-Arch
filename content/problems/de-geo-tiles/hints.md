## 1

Two separate things can go wrong: the render can be late, and the map can be slow. For the render, find the biggest task: 360 s of work on one executor, against a 300 s deadline. For the map, ask what a tile load waits for when nothing stands between the apps and the bucket.

## 2

More nodes can't shorten one task; "Salting (split hot tasks)" can. Split the biggest cells into pieces of a few dozen seconds, and the render's length becomes the total work divided by the executors. For the tiles, a CDN answers the popular ones from its own copy, so the bucket's speed only matters for the few misses. Its TTL decides how many misses there are: the longest the statement allows is the best here.

## 3

A Client (500 requests/s) calls an Amazon CloudFront CDN (TTL 600 s, "Coalesce misses (stampede guard)" on) wired with HTTP to an Amazon S3 Object Storage card. An Apache Spark on Amazon EMR Batch Compute card with 5 instances (4 executors per node) and "Salting (split hot tasks)" at 16 is wired with Query to the same bucket.
