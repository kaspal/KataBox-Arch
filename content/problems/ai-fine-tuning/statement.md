# Fine-Tuning Pipeline

## The product

Your company sells a support assistant to 40 business customers, and each customer gets its own small adapter: a LoRA fine-tune of the base model on that customer's support conversations. Every night a pipeline refreshes all 40 adapters. First a data-prep job reads the day's conversations from the conversation store, removes personal data, deduplicates and tokenizes them, and writes one training set per customer to Object Storage. Then a training job fine-tunes one adapter per customer, one GPU each, on Amazon SageMaker Training, reads its training set and records the finished adapter in the model registry. The morning's assistants load the new adapters, so the training must be done in time.

GPUs are the bill. The team wants the training on managed spot capacity, which costs about a third of on-demand. The price of spot is that the cloud can take it back, and on a busy night a region can run out of spot GPUs altogether for a while.

**Scaled time.** The real night is minutes in the simulator: time is scaled down 36 times, so 1 simulated second stands for 36 real seconds. Every number below is in simulated time.

## What you must meet

| Goal | Target |
| --- | --- |
| Data prep | 40 tasks of 30 executor-seconds each, starting at 0 s |
| Training | 40 tasks of 200 GPU-seconds each, starting at 150 s |
| Deadline | each job finishes within 450 s of its own start |
| Errors | 0.1% or less |
| Budget | $20,000 per month |

The monthly cost is what the cards would cost if they ran all month, the same rule as every other problem. A Batch Compute node of the SageMaker Training flavour is one GPU instance (an ml.g5.xlarge class machine, "Executors per node" 1) at $1,029 a month on demand; the share set by "Spot share" runs on spot capacity at 35% of that price, $360.15 a month at 100%. An Apache Spark on Amazon EMR node costs $175 a month and runs 4 executors. Prices are the registry's teaching prices.

## The traffic

- **Prepare tonight's training data** (a job). It starts at 0 s and splits into 40 tasks, one per customer. Each task waits for a free executor, holds it for its work (each run varies a little, up to about 1.5 times at worst, plus the task overhead), then reads the conversation store (a NoSQL Store) and writes its training set to Object Storage.
- **Fine-tune one adapter per customer** (a job). It starts at 150 s and splits into 40 tasks of 200 GPU-seconds, one per customer (about 2 real hours on one GPU). Each task holds one GPU, then reads its training set from Object Storage and writes the adapter's record to the model registry (a SQL Database). A task can't be split over several GPUs.

When the cloud takes spot capacity back, that share of the card's spot executors goes away until the capacity returns, and the same share of its running tasks stop and start again. On-demand executors are never taken back. Without checkpoints a stopped task starts again from zero. With "Checkpoints" on, it starts again from its last checkpoint (one every 10% of the task), saved to the job's storage.

## The tests

One test is visible. You can run it as often as you like:

- **A quiet night**: both jobs run with no interruptions.

One more test is hidden, and you see only its name: **The region runs out of spot GPUs late in the training**. Your design has to pass both.
