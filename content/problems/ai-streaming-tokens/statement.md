# Streaming Tokens to 1M Users

## The product

Your consumer assistant app has a million people with it open on a weekday evening. The app keeps a WebSocket open to your gateways, and when someone sends a message, the answer streams back over it token by token. People judge the app by how fast the first words appear; once the answer is flowing, they read along. You run an open-weights model yourself, with vLLM, on GPU nodes you rent by the month. The busiest part of the evening brings half again as many messages for a few hours.

## What you must meet

| Goal | Target |
| --- | --- |
| Users with the app open | 1,000,000, at least 95% of them connected |
| Peak traffic | 100 messages/s |
| Time to first token, p95 | 1 s or less |
| p95 latency (the whole answer) | 20 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $28,000 per month |

## The traffic

- **Users with the assistant open**. A million clients hold a WebSocket to your WebSocket Gateway cards. A gateway instance holds up to its Max connections, and no more than its Memory allows at 20 KB per connection.
- **Send a message and stream the answer** (100% of the messages). The message arrives over the WebSocket, the gateway passes it to your App Servers, and they call a Model Inference card for a chat answer. An App Server holds its slot until the whole answer has streamed. A message sends about 1,000 tokens to the model (the conversation so far; 2,000 at p95) and gets back a typical answer of about 300 tokens (700 at p95). An answer takes several seconds to stream, so the app waits up to 60 s for it: set the Client's Timeout to 60,000 ms.

## Your GPUs

Use **vLLM on GPU** Model Inference cards and keep the card's speeds: the first token comes after 200 ms plus the prompt read at 5,000 tokens a second, and then one answer alone is written at 80 tokens a second. One GPU writes up to **Batch slots per GPU** answers at the same time, and every answer in the batch slows the others: with a full batch, each is written at half speed. A message that finds every slot busy waits, and that wait is part of its time to first token. Your model and its conversations fit at most **64 answers at once on one GPU**: keep Batch slots per GPU at 64 or less.

A vLLM card is a GPU node pool; its **Instances** are its GPUs, and each costs $734 a month.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak, with a million users connected.

One more test is hidden, and you see only its name: **The evening peak: 1.5 times the messages for 3 minutes**. A real peak lasts hours; 3 minutes is long enough for any queue to show. Your design has to pass both.
