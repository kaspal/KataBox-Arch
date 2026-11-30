## 1

Count the tokens. A short text uses about 180 tokens and a description about 3,000. How many tokens a minute does a normal day send to the model, and how many does a sale at four times the traffic send? Compare both with 450,000.

## 2

Most short texts have been translated before, word for word, and a translation doesn't go out of date. A cache in front of the model that keeps answers for a long time answers most of them without a model call. The descriptions are a different problem: nobody waits for them, so they don't need the real-time API or its per-minute limit at all.

## 3

Put a Redis Cache between a Go App Server and a Claude API card in real time, with a TTL of 86,400 s (a day). Send the descriptions through an Amazon SQS Queue to Celery Workers (3 instances, Concurrency per instance 64) that call a second Claude API card with "API mode" set to "Batch (cheaper, slower)".
