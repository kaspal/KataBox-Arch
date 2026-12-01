## 1

How old is a change when it reaches the index? If the catalogue is re-embedded in a batch once a night, a price changed at 9 am is wrong in every answer until the next morning. What has to happen to each change, one at a time, for it to show in answers within seconds?

## 2

Let the database's change stream drive the index: a worker consumes each committed change, embeds the product and writes the vector. Then size that path for the busiest minute, not the average. A Stream hands out one message per partition at a time, and each change takes a Worker about 0.2 s, so the partitions cap how many changes a second you can embed. Six times the changes needs several times the partitions.

## 3

Wire the PostgreSQL catalogue to an Apache Kafka Stream with 48 partitions, consumed by a Celery Worker with Concurrency per instance 32 that calls the NVIDIA Triton embedding card (Model type "Embeddings") and writes to a Qdrant vector card (Vectors (millions) 2). The App Servers (Go, 2 instances) call the same embedding card, the vector card and a Claude API card for questions.
