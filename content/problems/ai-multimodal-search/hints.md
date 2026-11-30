## 1

Three stages, three kinds of server: two GPUs and one vector index. On a normal day, which one is the busiest? Which one would fill first at three times the traffic? The GPUs cost the most, but that doesn't make them the limit.

## 2

A search over 100 million vectors in one shard takes about 48 ms and holds one of the shard's 16 slots, so one shard finishes at most about 330 searches a second. A normal day already uses about half of that, and holiday traffic is 450 a second. No cache helps: every query is different. Shards add slots, and each shard's searches get a little faster because it holds fewer vectors. Then check the App Servers: they hold a slot for the whole request, and a photo search is slow.

## 3

An AWS ALB in front of 4 Go App Servers. One NVIDIA Triton card with Model type Embeddings and one with Model type Classifier, 1 instance each. A Qdrant Vector Database with 3 shards and 100 million vectors.
