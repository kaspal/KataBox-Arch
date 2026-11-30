# Meeting Transcription in Real Time

## The product

Your video-call product shows live captions and keeps a transcript of every meeting. While a meeting runs, its app sends the last 5 seconds of audio to your service, and the words come back as captions. Captions are only useful while they keep up with the speaker. Meetings run all day, every working day, and most of them start on the hour: at 9 a.m. three times as many meetings are live as in a normal hour, for the first stretch of the morning.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 80 chunks/s (about 400 live meetings) |
| p95 latency (a chunk, from upload to its text) | 2,000 ms or less |
| Availability | 99% or more |
| Errors | 1% or less |
| Budget | $160,000 per month |

## The traffic

- **Transcribe 5 seconds of a meeting** (100%). The request may pass a load balancer, reaches your App Servers, and they call a Model Inference card that turns the audio into text. A 5-second chunk is about 250 audio tokens in (300 at p95) and about 15 text tokens out (30 at p95).

## The models you can use

- **A hosted speech-to-text API.** The OpenAI API and the Gemini API cards both transcribe audio. Your account with each allows **8,000 requests a minute** and **6,000,000 tokens a minute**, for all your keys with that provider together. Those are your account's limits and you can't raise them (the simulator applies them to every card of that provider; the Inspector shows them, read-only). A call over a limit is refused with a 429. Tokens are billed at the card's prices.
- **Your own GPUs.** An **NVIDIA Triton** Model Inference card runs an open speech model. Set its Model type to "Chat (text generation)", the card's mode for models that write their output token by token, and keep its speeds: the first token after 5 ms plus the audio read at 5,000 tokens a second, then 80 tokens a second for one chunk alone. Triton batches: one GPU works on up to **Batch slots per GPU** chunks at once (64 on this card, the most the model fits in memory), and with a full batch each chunk is written at half speed. A chunk that finds every slot busy waits. The card's **Instances** are its GPUs, and each costs $734 a month.

An App Server holds its slot for the whole model call. The client gives up after 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal hour**: the traffic above, at peak.

One more test is hidden, and you see only its name: **9 a.m.: three times the meetings**. Your design has to pass both.
