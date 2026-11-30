# Editorial

## Where the load goes

Each request is one call to the model. On vLLM a call takes about 200 ms to start, reads the prompt at about 5,000 tokens a second (80 ms for 400 tokens) and writes about 30 tokens at up to 80 tokens a second, slower when the GPU is busy: about 0.7 s for a typical email, 1.2 s for a long one. At 60 requests a second, about 45 are in flight. With the default 16 Batch slots per GPU, 2 instances have 32 slots: too few. At 32 slots per GPU, the GPUs were 98% busy on a normal day and the p95 was about 3.4 s.

The two hidden tests deploy a new build of the Microservice 20 seconds in, and a person rolls it back by hand 60 seconds later:

- **"The new model breaks its output format"**: half of the answers from the new version are not three well-formed replies, and the service returns an error for them. The test allows 0.5% errors.
- **"The new model is much slower"**: the new version answers correctly but takes 1.5 s longer per request. The test keeps the 2,000 ms p95 limit.

## The reference design

An AWS ALB sends the requests to the Reply model service, a Microservice with 2 instances. It calls a vLLM Model Inference card with 2 instances, Model type Chat, and Batch slots per GPU raised from 16 to 64. Three deploy settings change on the Microservice:

- **Rollout per stage 10%**: a new build first reaches a tenth of the service's instances, so a tenth of the requests.
- **Bake time 60 s**: each stage runs for a minute before the next one. This only has to be longer than the time the health checks need to see a bad stage (2 s here; a real canary analysis compares error rates and latency for minutes). With a Bake time of 0, the build goes everywhere at once whatever the rollout share says.
- **Automatic rollback on**: the health checks notice the bad stage 2 seconds after it starts and roll it back.

It costs about $1,633 per month: $1,468 for the two GPUs, $140 for the service and $25 for the ALB. On a normal day the GPUs are about 37% busy, the p95 is about 1,264 ms and there are no errors.

When the new model breaks its format, it reaches 10% of the requests for about 2 seconds, and half of those fail: about 0.11% errors over the run, against a limit of 0.5%. When the new model is slow, the same 10% are slow for 2 seconds, and the p95 doesn't move: about 1,264 ms, no errors.

Each setting matters on its own. Measured on the same design:

- Automatic rollback alone (everything at once, rolled back after 2 s): about 0.95% errors in the format test. For those 2 seconds every user gets the bad model.
- Stages alone (10% per stage, 60 s bake, no automatic rollback): the bad build stays on 10% of the requests for the whole minute until the hand rollback. About 3.5% errors in the format test, and a p95 of about 2,158 ms in the slow test.
- A larger first stage (25%, 60 s bake, automatic rollback) still passes, with about 0.24% errors: the size of the first stage sets how many users see a bad model.

For the cost challenge, the proof search found nothing below 96% of the reference's cost ($1,563): both GPUs are needed for the normal day's load, and the rollout settings are free. This problem has no cost challenge.

## Why the first try breaks

The first try has the same cards and the same GPUs, with the Microservice's default deploy settings: Rollout per stage 100%, Bake time 0, no automatic rollback. A normal day passes exactly as the reference does.

When the new model breaks its format, every instance runs it from second 20 until the hand rollback at second 80: about 33.7% of all requests fail. When the new model is slow, every request takes 1.5 s longer for that minute. Each one holds a service slot for longer, the service's slots fill up (82% busy over the run), and requests are dropped: about 8.0% errors, with a p95 of about 4,860 ms.

The point is this: a new model is a deploy like any other, and it is more likely than a code change to fail in a way the tests missed. Expose it to a few users first, and let the system, not a person, take it back.

## What the simulator leaves out

The new model's answers are not judged: a "bad" model here is one that returns errors or answers slowly. A real canary also compares answer quality (how often users pick a suggestion, how often the format check rejects an answer), and that takes minutes or hours of traffic, not 2 seconds. In the simulator, automatic rollback notices every deploy one health interval after a stage starts, so it is only meaningful for a deploy that is actually bad. The model's weights are part of the service's build here; in practice they are often loaded by the GPU servers, and swapping them takes time. Shadow traffic (sending copies of requests to the new model without showing its answers) is not modelled.

## Things to try

- Turn on Automatic rollback in the first try without changing the other two settings, and run "The new model breaks its output format".
- Set the reference's Bake time to 0 and run the same test. Which setting did the rollout share depend on?
- Turn off Automatic rollback in the reference and run "The new model is much slower". How far does the build get before the hand rollback?
