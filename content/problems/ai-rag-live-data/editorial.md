# Editorial

## Where the load goes

Two flows share this design. Questions (5 a second) are slow and expensive: an embedding, a vector search and a chat model call of about 1,100 tokens, which is almost the whole bill. Changes (20 a second) are cheap but many: a database write the merchant waits for, then an embedding and a vector write that nobody waits for, except every shopper who asks about that product next.

Freshness is the second flow's latency, measured at completion: from the merchant's save until the product's new vector is in the index. The limit is the same 10 s p95 as the answers. So the question is not whether the index gets updated, but how long a change waits on its way there, on a normal day and in the busiest minute.

The hidden tests push on that wait. "A big merchant imports a new price list: six times the changes" sends about 120 changes a second for 90 s. "The change stream is down for 20 s" kills the Stream at second 20 of a 120 s test; its limit is a p95 of 30 s, and no change may be lost.

## The reference design

The Web client calls Go App Servers (2 instances). For a question they call an NVIDIA Triton card with Model type "Embeddings", a Qdrant vector card with Vectors (millions) 2, and a Claude API card. For a change they write to a PostgreSQL catalogue. The catalogue's committed changes go to an Apache Kafka Stream with 48 partitions (change data capture), consumed by a Celery Worker with Concurrency per instance 32, which calls the same embedding card and writes the vector to Qdrant.

It costs about $42,496 per month: $40,075 for the chat model's tokens, $1,468 for the embedding GPUs, $260 each for the catalogue and the vector database, $153 for the Stream, and $140 each for the App Servers and the Workers. 71% of the budget.

On a normal day the p95 is about 2.8 s, set by the questions; a change reaches the index in a fraction of a second. In the price-list import the Workers are about 41% busy and the p95 is about 0.55 s: now almost every request is a change, and every change is fresh within about half a second. When the Stream is down for 20 s, the database keeps the committed changes in its log (its CDC buffer holds 300 s) and publishes them when the Stream is back; the Workers catch up, the p95 is about 13.3 s, and no change is lost.

Over 20 seeds the worst test used at most 50% of a limit (the stream outage's p95).

Each change from a default has a reason:
- **Model type "Embeddings"** on the Triton card: it is the embedding model, not a classifier.
- **Vectors (millions) 2**: the index holds about 2 million products, and a search over fewer vectors per shard is faster.
- **48 partitions**: a Stream hands out one message per partition at a time, and a change takes a Worker about 0.2 s (the Worker's own work, the embedding and the vector write). With the default 6 partitions the pipeline handles about 30 changes a second, enough for a normal day and far too few for 120.
- **Concurrency per instance 32**: the Workers mostly wait on the embedding call and the write, so more threads per instance cost nothing here, and 64 slots keep up with 48 partitions with room to spare.

The cost challenge found nothing at 80% of this cost or less: the chat model's tokens are about 94% of the bill.

## Why the first try breaks

A common first try keeps the catalogue as the source of truth and re-embeds it in a batch every night: the same design, but the Stream is consumed by an Apache Flink card with a Tumbling Window whose Window length is 86,400 s, which embeds the day's changes when the window closes. It costs about the same, about $43,495 a month.

It fails every test, the normal day included, because none of the changes in a test reaches the index before the window closes, the next night. The simulator counts each one at its age when the run and its drain end, so the p95 is about 86 s on a normal day, about 116 s in the price-list import and about 144 s in the stream outage: in real life, it would be up to a day. Every answer about a product changed today is stale.

Streaming the changes isn't enough on its own. With CDC and Workers but the default sizes (6 partitions, Workers at Concurrency per instance 8), the normal day passes at about 2.8 s and the stream outage at about 18.3 s, but the price-list import fails: about 120 changes a second arrive and about 30 a second get through, so the backlog grows for the whole import and the p95 is over a minute again.

The point is this: in RAG over live data, the index is a copy of the database, and its freshness is a latency like any other. Drive the copy from the database's own change stream so every committed change is embedded once, as it happens, and size the stream's partitions and its consumers for the busiest burst of changes you expect, not for the average.

## Trade-offs

- **CDC or a write from the App Server.** The App Server could publish each change itself after the commit. A crash between the commit and the publish would lose that change for good; CDC reads the database's log, so a committed change is always published, and the stream outage test shows it waiting instead of disappearing.
- **Sharing the embedding GPUs.** Questions and changes use the same embedding card. Here it is lightly loaded (about 9% busy during the import); a bigger import could slow the shoppers' questions, and then a separate card for the change pipeline would protect them.
- **A nightly job still has a place**: a full re-embed when you change the embedding model. It just can't be how the index keeps up.

## What the simulator leaves out

The simulator doesn't check what an answer says, so a stale answer shows only as the change's latency, not as a wrong price; the run counts unfinished changes at their age when it ends, so the first try's 86 s stands for "until tomorrow night". Changes to the same product keep their order through the Stream, as Kafka partitions keyed by product do; deletes, and re-chunking a long description into several vectors, are not simulated. The embedding card's speed is the registry's teaching figure for a Triton model.

## Things to try

- Set the Stream's partitions back to 6 and run the price-list import. Watch the backlog grow.
- Replace the Workers with the nightly Flink card and run "A normal day". Compare the p95 with the length of the run.
- Set the Workers' Concurrency per instance to 4 and run the price-list import. Find out whether the partitions or the Worker slots are the limit now.
