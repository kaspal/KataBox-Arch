## 1

The Git host waits 10 seconds, and a review takes about 3. That is fine today. What happens to the webhook when the model takes 10 seconds, or refuses calls for a minute? Who tries again?

## 2

Count tokens, not requests. 3 reviews a second × about 4,080 tokens is about 734,000 tokens a minute: 61% of your token limit, while you use under 10% of the request limit. If the provider lowers that limit, many calls are refused for as long as the cut lasts. Answer the webhook as soon as it is safely queued, and let Workers do the review. A queue's default 3 retries are spent in about 7 seconds; a cut that lasts a minute needs retries that last longer.

## 3

An AWS ALB in front of 2 Go App Servers that publish each webhook to an Amazon SQS Queue with Maximum retries 10 and a Dead-Letter Queue. 2 Celery Workers with 32 slots each consume it and call one Claude API card (Model type Chat).
