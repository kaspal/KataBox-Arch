## 1

Count waves. A run takes about 500 s, and a slow one nearly 900 s. How many GPUs do you need so that every run starts at once, and how many on-demand GPUs does the budget pay for? Then ask what happens to a run that is 80% done when its spot GPU is taken back.

## 2

Without checkpoints, every run on a reclaimed spot GPU loses everything it did, and must start again from zero late in the night. With checkpoints it loses at most a tenth. But checkpoints can't help if no GPU is left to resume on: when spot runs out, only your on-demand GPUs keep working. Keep enough of them to finish the reclaimed runs' last stretch before the deadline, and put the rest on spot.

## 3

Use one SageMaker Training card with 60 instances, "Spot share" 75% and "Checkpoints" on, wired to an Amazon S3 bucket. That is 15 on-demand GPUs and 45 spot GPUs.
