# Image Captions in Batch

## The product

You run a stock-photo marketplace. Photographers upload about a million new photos a day, and every photo needs a short caption: the search index uses it, and so does the alt text that screen readers read. A vision model writes the captions. A photo goes on sale as soon as it is uploaded; its caption may arrive any time before the next day's search index is built, so no person waits on any single call.

The company has set a monthly budget for captioning, and the model is almost all of it.

**Scaled time.** A real caption may be a day late. The simulator runs minutes, so "before tomorrow's index" becomes "within 60 seconds of being queued". The traffic and the token sizes are real.

## What you must meet

| Goal | Target |
| --- | --- |
| Photos to caption | 12 photos/s |
| Deadline (p95, from queued to caption stored) | 60 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost photos | none |
| Dead-lettered photos | none |
| Budget | $80,000 per month |

The monthly cost is what the run's rate would cost if it went on for a whole month, the same rule as every other problem. Token prices are the registry's teaching prices.

## The traffic

- **Caption a new photo** (100%). A Scheduler publishes each new photo to a Queue. A Worker takes it from the Queue, reads the photo from Object Storage, sends it to a Model Inference card (a chat model that reads images), and writes the caption to a NoSQL Store. The time measured is from the moment the photo is queued until its caption is stored.

A photo is resized before it is sent, so it always costs about 1,600 prompt tokens (1,700 at p95, with the instructions). A caption is about 60 tokens (120 at p95). The model provider's account allows 10,000 requests and 4,000,000 tokens a minute (the card's "Requests per minute limit" and "Tokens per minute limit"): the simulator applies them to every Claude API card (the Inspector shows them, read-only). A Worker keeps its slot for the whole model call.

When a call fails, the Queue tries the photo again after a backoff, up to its "Maximum retries". A photo that fails every retry goes to a Dead-Letter Queue if one is wired to the Queue; otherwise it is lost. A photo in the Dead-Letter Queue never got a caption, so the judge counts it: none is allowed.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day's uploads**: 12 photos a second for two minutes.

Two more tests are hidden, and you see only their names: **Twice the uploads after a holiday** and **The model provider is down for 30 s**. Your design has to pass all three.
