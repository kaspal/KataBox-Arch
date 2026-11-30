# Editorial

## Where the load goes

Three parts of the design hold something for a long time, and each must be sized by how much it holds at once.

- **Connections.** A million WebSockets at 20 KB each are about 20 GB of gateway memory. A Phoenix Channels instance holds up to 1,000,000 connections, but with the default 8 GB of Memory only about 419,000; with 16 GB, about 838,000. Two instances of 16 GB hold about 1.68 million, so a million fill them about 60%.
- **Streams on the App Servers.** An App Server holds its slot until the answer has streamed, about 6 s. At the peak of 150 messages a second that is about 900 slots held at once (Little's law), far more than the default 2 × 64.
- **Answers on the GPUs.** This is the expensive part, and the one the time to first token depends on.

Before the first token, a message needs 200 ms plus its prompt read at 5,000 tokens a second: 0.2 + 1,000 ÷ 5,000 = 0.4 s for a typical one, 0.6 s for a long one. That is the time to first token when a slot is free, and the limit is 1 s. With B of a GPU's 64 slots busy, each answer is written at 80 × (1 − 0.5 × B ÷ 64) tokens a second, so a full GPU writes at most 64 × 40 = 2,560 tokens a second. And when all 64 slots are busy, a new message waits for one: the wait is added to its time to first token, and it grows for as long as more messages arrive than leave.

At the peak, 150 messages a second of a typical 300 tokens are 45,000 tokens a second: about 18 GPUs at full batches. That is the trap. Full batches are exactly the point where messages start to wait, and the average answer is longer than the typical one (long answers pull it up), so 18 GPUs are less than full-batch capacity, not more.

## The reference design

A Mobile client with a Timeout of 60,000 ms connects to a Phoenix Channels WebSocket Gateway card with 2 instances and 16 GB of Memory. The gateway passes messages to a Go App Server card with 4 instances and a Concurrency per instance of 512. The App Servers call four vLLM on GPU cards, GPU nodes A to D, each with 7 Instances and Batch slots per GPU at 64: 28 GPUs. It costs about $20,972 per month: $20,552 for the 28 GPUs, $280 for the App Servers and $140 for the gateways.

On a normal evening the GPUs are about 28% busy, the time to first token p95 is about 614 ms (the long prompts' read time: nothing waits) and the whole answer's p95 is about 10.7 s. At the peak the GPUs are about 49% busy, about half the slots of each GPU, and the time to first token p95 stays at about 614 ms: the peak never fills a batch, so no message waits for a slot. The whole answer's p95 rises to about 12.1 s, because fuller batches write each answer a little slower. The App Servers are about 43% busy. There are no errors.

Why each prop changed:
- **Client Timeout 60,000 ms.** An answer streams for several seconds, and the longest take over 30 s in a busy batch; the default 5 s would cut them off.
- **Gateway Memory 16 GB.** At the default 8 GB, two instances hold about 838,000 connections, fewer than a million, and "A normal evening" fails at once (about 99.9% errors).
- **App Server Concurrency per instance 512, 4 instances.** About 900 streams are held at the peak. With 4 instances at the default 64 slots, the App Servers drop messages even on a normal evening (about 14.5% errors).
- **Batch slots per GPU 64.** vLLM's card default is 16. With 16 slots a full GPU writes only 640 tokens a second: the same 28 GPUs run full on a normal evening, and the whole answer's p95 is about 43.8 s.
- **28 GPUs in four nodes.** The peak leaves about half the slots free. 24 GPUs pass too (about 62% busy at the peak, the same 614 ms); 21 GPUs are on the edge, with a time to first token p95 of about 1.55 s on one run and a pass on others.

The cost challenge found no design under 80% of the reference's cost that passes (its best cost 89%): the GPUs are 98% of the bill, and a fleet small enough to save a fifth of it fills its batches at the peak.

## Why the first try breaks

A common first try sizes the fleet by the peak's tokens at full batches: 150 × 300 = 45,000 tokens a second, divided by 2,560, is 17.6, so 18 GPUs in three nodes of 6. With the same client, gateways and App Servers it costs about $13,632 a month, and it passes "A normal evening": the GPUs are about 49% busy, the time to first token p95 is about 614 ms and the whole answer's p95 about 12.1 s.

At the peak, each of the 18 GPUs gets about 8.3 messages a second, and with the average answer longer than the typical 300 tokens, that asks for more than the 2,560 tokens a second a full GPU can write. The batches fill (about 93% busy over the run) and new messages queue for a slot. The queue grows for the whole 3 minutes: the time to first token p95 is about 26.7 s against a limit of 1 s, and the whole answer's p95 about 37.4 s against 20 s. There are almost no errors (the app waits up to 60 s); the users just stare at an empty bubble.

The point is this: for a streaming product, the time to first token is the latency users feel, and it depends on one thing, whether a batch slot is free when the message arrives. A GPU writes the most tokens with a full batch, which is exactly when there are no free slots. Size the fleet so the peak leaves room in every batch, and size the gateways and App Servers by what they hold at once, not by requests a second.

## What the simulator leaves out

The quality of the answers is not simulated. The stream itself is not simulated token by token: the WebSocket carries the message in and the answer counts as done when its last token is written; the gateways' work per pushed token is not modelled. Prompt reading (prefill) is not slowed by a busy batch here, a simplification: on a real GPU, long prompts compete with the answers being written. GPU memory is not simulated, so the limit of 64 answers per GPU comes from the statement. The slowdown in a batch is a straight line, a modelling choice. Starting GPU nodes and loading the model are not simulated, and a Model Inference card can't be autoscaled here; a real fleet would scale between the quiet afternoon and the evening peak. The GPU price is the registry's teaching figure.

## Things to try

- Take a node out of the reference (three nodes of 7) and run the peak. Then three nodes of 8.
- Set the reference's Batch slots per GPU to the card default of 16 and run "A normal evening". Count the tokens a second one GPU can write.
- Set the gateway's Memory back to 8 GB and count the connections two instances hold.
