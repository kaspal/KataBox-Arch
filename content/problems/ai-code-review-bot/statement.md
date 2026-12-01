# Code Review Bot on Pull Requests

## The product

You run a code review bot used by thousands of software teams. When someone opens or updates a pull request, their Git host sends your service a webhook. Your bot reads the diff with the files around it, asks a hosted language model for a short review, and posts the comments back on the pull request through the Git host's API. The Git host waits up to 10 seconds for your service to answer the webhook. If it gets no answer in time, it marks the delivery as failed and does not send it again, so that pull request never gets a review.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 3 webhooks/s |
| p95 completion latency | 30 s or less (review posted) |
| Availability | 99.9% or more |
| Errors | 0.5% or less |
| Lost messages | None |
| Dead-lettered messages | None |
| Budget | $110,000 per month |

## The traffic

There is one request type.

- **Review a pull request** (100%). The webhook may pass a load balancer and reaches your App Servers. Then the review needs a call to a Model Inference card with Model type set to Chat, and a call to the Git host's API (`git-host`, about 300 ms, up to 1.5 s) to post the comments. The App Server can make these calls itself, or publish the webhook to a broker for a Worker to make them.

Latency is measured to completion: from the moment the webhook arrives until the comments are posted. The Git host is your Client card: set its Timeout to 10,000 ms. That is the Git host's setting, not yours.

The prompt is long: the diff plus the surrounding code is about 4,000 tokens on average, 9,000 at p95. The review is short, about 80 tokens (160 at p95). On a normal day the model answers in about 3 s, and a large pull request can take twice that.

The model is the Claude API flavour. Your account's limits are **2,000 requests a minute** and **1,200,000 tokens a minute**. They are not a design choice: the simulator applies them to every Claude API card (the Inspector shows them, read-only). A call over a limit is refused with a rate-limit error (an HTTP 429). Use the Real time API mode. The tokens are most of the bill.

A review that ends up in a Dead-Letter Queue is kept, but nobody sees it, so the judge counts it: none is allowed.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **The provider cuts your token limit** and **The model API slows down**. Your design has to pass all three.
