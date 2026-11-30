## 1

Count what two GPUs can make. A full batch of 64 writes each image at 40 tokens a second, so one GPU makes at most 64 × 40 ÷ 400 = 6.4 images a second. How many images a second arrive in a free-tier rush? Where do the extra ones wait, and who waits behind them?

## 2

You can't afford enough GPUs for the rush, and you don't need them: free users accept waiting. What you need is for a paid job never to wait behind a free one. A queue that hands out jobs not marked bulk first does that, but only if the jobs wait in the queue. If the Workers take more jobs than the GPUs have slots, the extra jobs wait on the GPU in arrival order, where no priority applies.

## 3

A Go App Server publishes to a RabbitMQ Queue with "Live before bulk (priority)" on. Celery Workers (2 instances, Concurrency per instance 64: 128 slots) call an NVIDIA Triton card with 2 Instances, Batch slots per GPU 64 (128 slots) and Model type "Chat (text generation)".
