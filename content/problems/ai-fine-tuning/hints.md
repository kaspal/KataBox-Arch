## 1

Start with the training's timeline. A task is 200 GPU-seconds, up to about 1.5 times that with noise, and the deadline is 450 s. How many GPUs do you need so that no task waits for another? Then: if every task is stopped 180 s in and must start from zero, when can the last one finish?

## 2

In the hidden test the region has no spot GPUs at all for a while: every spot GPU goes, however many you have. Spare spot capacity, the usual insurance, doesn't help when the whole pool is gone. Two ways out: GPUs nobody can take back (look at the bill), or work that isn't thrown away. "Checkpoints" keep each task's last 10% mark, so a task stopped late redoes little.

## 3

An Apache Spark on Amazon EMR Batch Compute card with its defaults (4 nodes) for data prep, wired with Query to a DynamoDB NoSQL Store and an Amazon S3 Object Storage card. A SageMaker Training Batch Compute card with 40 instances, "Spot share" 100% and "Checkpoints" on, wired with Query to the S3 card and to a PostgreSQL SQL Database for the model registry.
