# Training with Spot GPUs (Checkpoints)

## The product

Your company gives each of its 60 largest customers a model trained on that customer's own data: a demand forecast, retrained every night on the day's new sales. Each model trains on one GPU for about 4 hours. The new models must be ready by 6 am, when the customers' planners log in. GPUs are the whole bill, and the finance team has set a budget that on-demand GPUs alone can't meet. Spot GPUs cost about a third as much, but the cloud can take them back at any moment, and on some nights there are none left to take.

**Scaled time.** The simulator runs about 23 minutes, so time is scaled down: one simulated second stands for 30 real seconds. A training run of about 500 GPU-seconds here stands for about 4 GPU-hours, and the deadline of 1,300 s stands for a night of about 11 hours.

## What you must meet

| Goal | Target |
| --- | --- |
| Every model trained | within 1,300 s of the job's start |
| Budget | $38,000 per month |

## The traffic

- **Retrain every customer's model tonight**. One job starts at second 0: 60 training runs, one per customer, each needing about 500 GPU-seconds (a run's time varies a little from night to night, and a few take up to about 1.8 times as long). Each run reads its customer's data from Object Storage and writes the new model back. A run holds one GPU from start to end; runs waiting for a GPU wait in line.

Draw the cluster as a Batch Compute card of flavour SageMaker Training, wired to an Amazon S3 bucket. Each instance is one GPU (an ml.g5.xlarge, "Executors per node" 1) and costs $1,029 a month on demand. "Spot share" puts that percentage of the instances on spot GPUs, which cost 35% of the on-demand price. When the cloud takes a spot GPU back, the run on it starts again on the next free GPU: from the beginning, or, with "Checkpoints" on, from its last saved checkpoint (one every 10% of the run). The simulator would also let a Spark card run this job on its CPU executors; a real training run needs a GPU, so keep the SageMaker Training flavour.

## The tests

One test is visible. You can run it as often as you like:

- **A quiet night**: the job above, with no spot GPU taken back.

Two more tests are hidden, and you see only their names: **Half the spot GPUs are taken back early in the night** and **Spot GPUs run out for the rest of the night**. Your design has to pass all three.
