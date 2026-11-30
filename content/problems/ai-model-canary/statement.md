# Canary Rollout of a New Model

## The product

You run the "suggested replies" feature of an email app: when someone opens an email, three short replies appear under it, written by a language model you fine-tune and host yourself. The model runs on vLLM, on your own GPUs, behind a small model-serving service that builds the prompt, calls the model and checks that the answer is three well-formed replies. Every week the ML team trains a new version, and it goes to production by deploying a new build of that service. The new version passed its offline tests, but offline tests miss things, and a model can fail in ways a code change can't.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 60 requests/s |
| p95 latency | 2,000 ms or less |
| Availability | 99.9% or more |
| Errors | 0.5% or less |
| Budget | $2,200 per month |

## The traffic

There is one request type.

- **Suggest replies to an email** (100%). The request may pass a load balancer and reaches the model-serving service, which must be a Microservice card. The service calls a Model Inference card with Model type set to Chat. The prompt is the email and its thread: about 400 tokens on average, 900 at p95. The answer is about 30 tokens, 60 at p95. A caller keeps its slot for the whole call.

Run the model on vLLM. One vLLM instance costs $734 a month; it works on up to 16 requests at once by default (its Batch slots per GPU), and each request decodes more slowly the more of them share the GPU.

A new model version ships as a deploy of the Microservice. The card has three deploy settings: **Rollout per stage** (the share of its instances that get the new build in each stage), **Bake time** (how long each stage runs before the next one; 0 sends the build everywhere at once) and **Automatic rollback** (the health checks roll a stage back when they see it). Without automatic rollback, a bad build stays until someone rolls it back by hand.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **The new model breaks its output format** and **The new model is much slower**. Your design has to pass all three.
