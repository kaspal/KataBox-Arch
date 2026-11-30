## 1

Count what the model can take: 400,000 tokens a minute is about 6,700 a second, and a question uses about 480. That is about 14 questions a second for all 1,000 sites together. How many arrive on a normal day, and what happens to the others if one site alone starts sending 30 a second?

## 2

The widget script is the same file for every visitor of a site: serve it from the edge, not from your servers. Most questions mean the same as an earlier one, but they are worded differently, so match them by meaning. And give every site key its own small allowance before the App Server, set above what your busiest real site sends, so one key can only ever spend its own share of the model.

## 3

Put a CloudFront CDN in front of an Amazon S3 bucket for the script. Send questions through a Redis token bucket Rate Limiter with a Limit of 4 per second and a Burst of 40, to Go App Servers (2 instances) that read a Redis Cache with Mode "Semantic (near-repeats)" and call a Claude API Model Inference card with its defaults.
