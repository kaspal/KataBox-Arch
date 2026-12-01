# Editorial

## Where the load goes

All numbers are in simulated time (36 times shorter than real time). Data prep is small: 40 tasks of 30 executor-seconds. Training is the night: 40 tasks of 200 GPU-seconds, 8,000 in all, and a task can't be split. With 40 GPUs every task starts at once, and the job takes as long as its slowest task: about 264 s on a quiet night, which leaves about 186 s of the 450 s deadline. With 20 GPUs, half the tasks wait for the other half, and two rounds of about 200 s or more don't fit.

The hidden test, "The region runs out of spot GPUs late in the training", takes every spot executor of every Batch Compute card at 330 s, 180 s into the training, and gives them back 40 s later. Most tasks are 70% to 90% done when they stop.

That changes what insurance works. With an ordinary reclaim, part of the spot capacity goes, and spare spot GPUs let the stopped tasks start again at once. Here the whole pool goes: 40 spot GPUs or 80, none are left, and every task waits the 40 s. What decides the night is how much work each task has to do again when the GPUs come back: all of it, or the part since its last checkpoint.

## The reference design

An Apache Spark on Amazon EMR card with its defaults (4 nodes, 16 executors) runs data prep, wired with Query to a DynamoDB NoSQL Store (the conversations) and an Amazon S3 Object Storage card (the training sets). A SageMaker Training card with 40 instances, "Spot share" 100% and "Checkpoints" on runs the training, wired with Query to the S3 card and to a PostgreSQL SQL Database (the model registry).

Three props change on the training card, each for the timeline:

- **40 instances**: one GPU per adapter, so no task waits for another.
- **Spot share 100%**: on-demand GPUs would cost about $42,121 a month for the same 40, over the budget.
- **Checkpoints on**: a task stopped late keeps its last 10% mark.

It costs about $15,367 per month: $14,406 for the 40 spot GPUs ($360.15 each), $700 for the Spark nodes, $260 for PostgreSQL and $1 for S3. On a quiet night data prep finishes in about 103 s and the training in about 264 s after its start.

When the region runs dry, every task stops at 180 s into the training and keeps its last checkpoint, between 60% and 90% of its work. At 220 s the GPUs are back and each task finishes its last 10% to 40%. The training ends about 328 s after its start, inside the 450 s deadline.

Fewer GPUs don't fit: 36 spot GPUs with checkpoints ($13,926) put four tasks behind the others, and those miss the deadline in the hidden test. 44 pass, for $16,808, without changing the answer.

Training needs GPUs: the training job is marked as GPU work, so on a Batch card without GPUs (an Apache Spark cluster, say) each task takes 30 times as long and the training misses the deadline. A cheap CPU cluster can't stand in for the SageMaker Training card.

## Why the first try breaks

A common first try is the same pipeline with the training on 40 spot GPUs and no checkpoints. It costs the same $15,367 and passes "A quiet night" in the same 264 s.

When the spot pool runs dry at 180 s, every task has thrown away its work. At 220 s the GPUs come back and all 40 tasks start again from zero, 200 s or more each. The training ends about 521 s after its start, 71 s past the deadline.

The usual fixes for spot don't reach this. 80 spot GPUs without checkpoints ($29,773, over the budget) lose all 80 and fail the same way. Half on-demand without checkpoints (40 GPUs at "Spot share" 50%, $28,744, over the budget) still restarts half the tasks from zero and misses the deadline. All on-demand meets it, for $42,121. Only checkpoints meet both the deadline and the budget.

The point is this: spare spot capacity insures against losing part of the pool; checkpoints insure against losing all of it. Long GPU tasks on spot need checkpoints, because a stopped task's progress is the one thing no amount of capacity can give back.

## What the simulator leaves out

Time is scaled 36 times shorter; the ratios between task time, outage and deadline are what matter. Training is modelled as independent tasks of GPU time: the 40 adapters don't talk to each other, and the model's quality, the learning rate and what restarting from a checkpoint does to the training are not simulated. Writing a checkpoint is free here; a real one takes time and storage. Real spot reclaims give a two-minute warning, and SageMaker's managed spot training can wait for capacity up to a limit you set; here the test decides when the GPUs come back. The training job starts at 150 s whether or not data prep is done; in a real pipeline a workflow would start it when prep finishes. Spot is priced at a flat 35% of on-demand. How much slower a CPU runs the training (30 times) is a modelling choice. The monthly cost assumes the cards run all month; a real nightly pipeline pays only for the hours it runs.

## Things to try

- Turn "Checkpoints" off on the reference and run the hidden test. Compare 220 s + 200 s with the deadline.
- Give the first try 80 spot GPUs and run the hidden test again. Why don't they help?
- Set the training card to 36 instances with checkpoints and count the tasks that wait.
