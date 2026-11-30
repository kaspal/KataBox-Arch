# Editorial

## Where the load goes

Every search makes three calls in a row: the encoder, the vector search and the re-ranker.

The two model stages are cheap per text query and expensive per photo. On Triton a call takes about 5 ms to start and reads 5,000 tokens a second: about 9 ms for a 20-token text query, about 125 ms for a 600-token photo (the re-ranker adds a few ms for its one-token answer). At 150 searches a second, 105 text queries keep about 1 slot busy on each GPU and 45 photo queries about 6. Photos are 30% of the searches and about 85% of the GPU work, and each GPU is still only about 11% busy.

The vector search is the stage that runs out first. In the simulator a search costs the card's 2 ms service time, times 1 + log2 of the vectors per shard in millions, times √(neighbours ÷ 10), times 1 + 0.15 ln(shards). With 100 million vectors in one shard and 100 neighbours: 2 × (1 + 6.6) × 3.2 ≈ 48 ms. A shard runs 16 searches at a time, so it finishes at most about 16 ÷ 0.048 ≈ 330 searches a second, fewer once the slow tail counts. Nothing can be cached in front of it: the queries don't repeat.

The hidden tests push the search past that:

- **"Holiday shopping (×3 all day)"** sends 450 searches a second for the whole test.
- **"Search by photo goes viral"** multiplies only the photo searches by 6: 270 photo and 105 text searches a second, 375 in all, and about five times the normal GPU work.

## The reference design

An AWS ALB sends the searches to 4 Go App Servers. They call an NVIDIA Triton card with Model type Embeddings (1 instance), a Qdrant Vector Database with 3 shards and 100 million vectors, and an NVIDIA Triton card with Model type Classifier (1 instance).

- **3 shards.** Each shard holds about 33 million vectors, so a search takes about 2 × (1 + 5.1) × 3.2 × 1.16 ≈ 45 ms, and the card has 48 slots: about 1,070 searches a second. Shards are mostly about slots: splitting the index three ways makes each search only about 7% faster, but triples how many run at once.
- **4 App Servers** (default 2). An App Server holds its slot for the whole request, about 0.3 s for a photo search. With 2, the App Servers were about 75% busy in the photo test; with 4, about 38%.
- **1 instance per GPU card.** Each GPU is about 57% busy in the photo test, its busiest. A second instance would add $734 a month for headroom nobody uses.

It costs about $2,553 per month: $734 for each Triton card, $780 for the three shards, $280 for the App Servers and $25 for the ALB. On a normal day the p95 is about 409 ms, the vector index is about 17% busy, and there are no errors.

During holiday shopping the index is about 50% busy, the GPUs about 32%, and the p95 stays at about 409 ms with no errors. When search by photo goes viral, the GPUs are about 57% busy and the index about 42%; the p95 rises to about 470 ms, because more of the searches are slow photo searches, and there are no errors.

2 shards ($2,293) also pass every test, with the index about 78% busy during the holiday test: it works, with little room for a busier day. For the cost challenge, the proof search found nothing below 84% of the reference's cost ($2,153). This problem has no cost challenge.

## Why the first try breaks

The first try is the same design with the Vector Database at its default 1 shard. It costs about $2,033 and passes a normal day: the one shard is about 54% busy, and the p95 is about 417 ms with no errors. The GPUs, nearly three quarters of the bill, are about 11% busy.

During holiday shopping, 450 searches a second meet a shard that finishes about 330 at best. Its queue fills and searches are refused: about 37.8% of the searches fail (the shard drops about 10,200), with a p95 of about 868 ms. When search by photo goes viral, 375 searches a second do the same: about 25.7% fail. The GPUs never get near full in either test.

The point is this: in an embed, retrieve, re-rank pipeline, the most expensive stage is not necessarily the one that limits it. At this size the index is a server with a fixed number of search slots, and with queries that never repeat, more shards are the only way to get more of them.

## What the simulator leaves out

It doesn't judge search quality: recall at 100 neighbours, how well one encoder places photos and words in the same space, and whether the re-ranker orders the results well are not simulated. The search time is a modelling choice (a formula over vectors per shard, neighbours and shards), not a measurement of Qdrant. Real vector databases usually send each query to every shard and merge the results; here each query goes to one shard. Index builds, memory, quantisation, filters (price, location) and listings being added or removed are not simulated. In the simulator a model call reads the same tokens at every model step, so the re-ranker reads the photo as the encoder does.

## Things to try

- Set the reference to 1 shard and run "Holiday shopping (×3 all day)". Watch which card fills.
- Give the first try a second instance on both Triton cards and run the holiday test again. What did the $1,468 buy?
- Set the App Servers back to 2 and run "Search by photo goes viral". How busy do they get, and why do photo searches hold slots longer?
