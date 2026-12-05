# Editorial

## Where the time goes

The render is 2,700 executor-seconds of work in 1,000 cells. Spread evenly over 20 executors, that is about 135 s, plus the task overhead (1,000 × 0.2 s ÷ 20 = 10 s). But it doesn't spread evenly. The cells follow the roads, and the densest city's cell is about 360 s of work in a single task, more than the whole 300 s window. One task runs on one executor, so no number of nodes can finish that cell in time: the other executors finish everything else and wait.

"Salting (split hot tasks)" changes the shape of the job. At 16, each of the 10 biggest cells (the top 1%) becomes 16 equal pieces on different executors: the densest city is 16 pieces of about 22 s, and the render's length is close to the total work divided by the executors again.

The tiles are a different problem. A tile load that goes straight to the bucket waits for Object Storage: about 50 ms at the median, longer in the tail, and 300 ms longer on a slow day. Every one of the 500 loads a second pays it. A CDN keeps its own copy of each tile it has served, for up to its TTL. Tile popularity is very uneven, so most loads hit a tile the CDN already holds and never reach the bucket. Only the misses pay the bucket's latency, and if they stay well under 5% of the loads, the p95 doesn't see them at all.

## The reference design

A Client (500 requests/s) calls an Amazon CloudFront CDN with a TTL of 600 s, wired with HTTP to an Amazon S3 Object Storage card, the tile bucket. An Apache Spark on Amazon EMR Batch Compute card with 5 instances (20 executors) and "Salting (split hot tasks)" at 16 is wired with Query to the same bucket. It costs about $4,385 per month: $3,439 for the CDN, $875 for the five Batch nodes and $72 for the bucket.

"A regular render, with map traffic" finishes the render in about 150 s and serves tiles with a p95 of about 14 ms. "The tile bucket is slow: every read takes 300 ms longer" barely touches either: the CDN answers almost every load (p95 about 14 ms), and the render, whose writes also slow down, finishes in about 173 s.

Why these props:

- **Salting at 16**: pieces of about 22 s keep any one piece far from setting the job's length. Salting at 4 also passes (about 199 s, and 237 s on the slow day), but each densest-city piece is still about 90 s.
- **5 nodes, not the default 4**: with salting, more executors do shorten the render. Four nodes finish in about 187 s and about 216 s on the slow day; the fifth node, $175 a month, buys about 40 s of margin.
- **"Coalesce misses (stampede guard)" on**: when a popular tile expires, the loads that miss it at the same moment wait for one answer from the bucket instead of all reaching it. tiles change every render, so the statement allows a CDN copy at most one render interval. Shorter is worse here: with a TTL of 300 s, more loads miss, and the slow-bucket test reaches a p95 of about 335 ms; with 60 s, about 356 ms.

The CDN is most of the bill: $1 per million loads, plus $0.085 per GB for the 20 KB tiles it sends, about $2,100 of its $3,439. It is worth it for the latency, and it costs less than it seems: without it the bucket bills about $2,817 a month for the same reads and their bytes ($0.09 per GB), instead of about $72.

There is no cost challenge for this problem.

## Why the first try breaks

A common first try uses the default Batch card (4 nodes, 16 executors, no salting) and lets the apps read the tiles from the bucket. It costs about $3,517 a month, most of it the bucket's reads and the bytes they send.

"A regular render, with map traffic" already shows the render problem: the densest cell alone needs about 360 s on one executor, and the render is still running when the test ends at 330 s (an SLO Breach on the deadline). The tiles are fine on a normal day: the p95 is about 135 ms, under the 250 ms target.

"The tile bucket is slow: every read takes 300 ms longer" breaks the map too: every load waits for the bucket, and the p95 rises to about 434 ms.

Fixing only one half isn't enough:

- **Salting without a CDN.** 5 nodes with salting at 16 and no CDN pass the regular render (p95 about 135 ms), but the slow bucket still takes the p95 to about 434 ms.
- **More nodes without salting.** 10 nodes still leave the render late: the densest cell is still 360 s on one executor.
- **Speculative execution.** It copies a task that runs much longer than the typical one, but the copy has the same 360 s of work: the reference's design with speculation instead of salting is still late.

## What the simulator leaves out

A real tile render reads speed data and road geometry, draws images and writes many files per cell; here a task is its work time and one write. Salting a real render means cutting a dense cell into sub-cells (or tiles) and stitching their edges, which costs extra work the simulator doesn't charge. The simulator splits exactly the biggest 1% of tasks; a real pipeline must know its dense areas in advance, from the road counts. The CDN here has unlimited capacity and one location; a real CDN has many edges, each with its own copy, and misses are a little more frequent. A new render doesn't purge the CDN: tiles stay up to their TTL old, which is why the TTL is bounded. Tile popularity is fixed in the tests; in reality it follows the time of day and the news.

## Things to try

- Set "Salting (split hot tasks)" to 1 on the reference and run the visible test: the render is late however many nodes you add.
- Remove the CDN and wire the Client straight to the bucket: the visible test still passes, the hidden one doesn't.
- Lower the CDN's TTL to 300 s and run the hidden test: watch the p95 climb with the miss rate.
