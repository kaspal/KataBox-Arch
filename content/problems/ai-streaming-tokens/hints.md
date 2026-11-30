## 1

There are three things to size, and each holds something for a long time: the gateways hold connections, the App Servers hold a slot for each answer while it streams, and the GPUs hold a batch slot for each answer. For each, work out how many are held at once at the peak.

## 2

The time to first token is about 0.4 s for a typical prompt, 0.6 s for a long one, as long as a batch slot is free. The moment every slot on a GPU is busy, new messages wait for one, and the wait goes straight into the time to first token. A GPU writes the most tokens with a full batch, so sizing the fleet to write the peak's tokens with full batches is exactly the size at which messages start to wait. Size it so the peak still leaves about half the slots free.

## 3

A Mobile client with a Timeout of 60,000 ms connects to a Phoenix Channels gateway card with 2 instances and 16 GB of Memory (about 838,000 connections each). Behind it, a Go App Server card with 4 instances and Concurrency per instance 512. The fleet: four vLLM on GPU cards of 7 Instances each (28 GPUs), Batch slots per GPU at 64.
