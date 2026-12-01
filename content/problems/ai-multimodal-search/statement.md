# Multimodal Search

## The product

You run the search box of a large second-hand marketplace with 100 million listings. Shoppers can type what they want ("green velvet armchair") or upload a photo of something they like. One encoder model turns either kind of query into a vector in the same space as the listings' photos and titles. Your service finds the 100 listings whose vectors are nearest to it, then a small re-ranking model scores those 100 against the query and returns them in the new order. Almost every query is different from every other one: there are no popular queries worth caching.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 150 searches/s |
| p95 latency | 700 ms or less |
| Availability | 99.9% or more |
| Errors | 0.5% or less |
| Budget | $3,400 per month |

## The traffic

Both request types take the same path. The request may pass a load balancer and reaches your App Servers. The App Server calls a Model Inference card with Model type set to Embeddings (the encoder), then a Vector Database, then a Model Inference card with Model type set to Classifier (the re-ranker). An App Server keeps its slot for the whole request.

- **Search the catalogue with words** (70%). The query is about 20 tokens (60 at p95).
- **Search the catalogue with a photo** (30%). The photo is about 600 tokens of image patches (1,000 at p95). The re-ranker compares the 100 candidates with the photo itself, so it reads those tokens too.

Run both models on NVIDIA Triton. A Triton instance costs $734 a month and works on 64 requests at once. A text query takes it about 10 ms; a photo about 130 ms.

Set "Vectors (millions)" on your Vector Database cards to 100, and keep the Service time at its default. Every search asks for the 100 nearest neighbours. In the simulator, a search takes longer the more vectors each shard holds and the more neighbours it asks for, and a little longer the more shards there are. Each shard runs 16 searches at a time, and a given query always goes to the same shard. With 100 million vectors in one shard, a search takes about 48 ms. Each shard costs $260 a month.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **Holiday shopping (×3 all day)** and **Search by photo goes viral**. Your design has to pass all three.
