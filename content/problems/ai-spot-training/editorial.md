# Editorial

## Where the time and the money go

Time here is scaled down: one simulated second stands for 30 real seconds, a run of about 500 s for about 4 GPU-hours, and the 1,300 s deadline for an 11-hour night.

Start with the deadline. A run takes about 500 s, and the slowest of 60 takes nearly 900 s. Two runs back to back on one GPU take 1,000 s at best and often more than 1,300 s, so in practice every run needs its own GPU from the start: 60 GPUs, one wave, done in about 900 s.

Then the money. 60 on-demand GPUs cost $61,740 a month, far over the $38,000 budget. Fewer on-demand GPUs mean two waves, and even 38 GPUs ($39,102, still over the budget) finished in about 1,170 s on one test and missed 1,300 s on another: the second wave depends on how slow the first one was. On-demand alone doesn't fit. Spot GPUs cost 35% of the price, so the question is how much of the cluster to put on spot, and what keeps the deadline when spot GPUs are taken back.

The hidden tests answer that from two sides. "Half the spot GPUs are taken back early in the night" takes half of them at second 300, when the runs are about 60% done, and doesn't give them back. "Spot GPUs run out for the rest of the night" takes every spot GPU at second 450, when most runs are about 90% done.

## The reference design

One SageMaker Training card with 60 instances, "Spot share" 75% and "Checkpoints" on, wired to an Amazon S3 bucket: 15 on-demand GPUs and 45 spot GPUs. It costs about $31,642 a month: about $15,435 for the on-demand GPUs and $16,200 for the spot ones, 83% of the budget.

On a quiet night all 60 runs start at once and the job ends at about 892 s.

When half the spot GPUs are taken back at second 300, 22 or so runs lose their GPU. With checkpoints each one keeps its progress up to its last saved 10%, so it needs only about 200 s more. The runs wait for the first GPUs to come free and finish there. The job ends at about 942 s.

When every spot GPU goes at second 450, 45 runs stop at about 90% and resume from their last checkpoint. Only the 15 on-demand GPUs are left. Each one first finishes its own run, then takes the stopped runs' last stretch, three or so each, about 50 to 100 s apiece. The job ends at about 850 s.

Over 20 seeds the slowest finishes were 928 s, 963 s and 977 s: at worst about 75% of the deadline.

Each change from a default has a reason:
- **60 instances**: one GPU per run, so nothing waits for a second wave on a quiet night.
- **"Checkpoints" on**: without them, spot is only safe if nothing is ever taken back. It costs nothing here.
- **"Spot share" 75%**: as much spot as the worst night allows. The on-demand GPUs are the floor that keeps working when spot runs out, and 15 of them can finish the 45 stopped runs' last 10% to 20% in time. With "Spot share" 90% (6 on-demand GPUs) the same test ended at about 1,202 s on its first seed, too close to the deadline to trust.

## Why the first try breaks

A common first try puts everything on spot to save money: the same 60 instances with "Spot share" 100% and no checkpoints. It costs about $21,610 and passes "A quiet night" at about 892 s.

When the spot GPUs run out at second 450, every run that wasn't done stops, and there is no GPU left to run it on: the job never finishes. Checkpoints alone don't fix it: with "Checkpoints" on and still 100% spot, the runs keep their progress but still have nowhere to resume, and the job never finishes either. Even 120 spot GPUs don't help: a run takes longer than the 450 s before spot runs out.

When half the spot GPUs are taken back, the first try's 30 stopped runs start again from zero after the others finish: about 1,230 s on the first seed, and over the deadline on 8 of 20 seeds.

The other way round, on-demand GPUs without checkpoints: half on demand and half on spot passes both hidden tests (the spot-run-out test ends at about 1,089 s), but costs $41,670, over the budget. Checkpoints are what let you cut the on-demand share to a quarter.

The point is this: spot capacity is cheap work that can stop at any moment. Checkpoints make a stop cost minutes instead of the whole run, and an on-demand floor makes sure something is still running when spot is gone. Size the floor for the work left when spot disappears, not for the whole job, and put everything else on spot.

## Trade-offs

- **Where the stop lands decides the floor.** Spot running out when the runs are 90% done leaves a little work per run for the on-demand GPUs. If it ran out at the start of the night, the floor would have to do almost everything, and the cheapest design would be very different. Look at how your spot capacity has really behaved before you size the floor.
- **Checkpoint cost.** A real checkpoint writes the model's state to storage and pauses training for a moment; checkpointing every 10% is cheap for a 4-hour run. The simulator doesn't charge for it.
- **More spot than runs** doesn't help: a run uses one GPU, so spare GPUs only matter after a reclaim, and only if they aren't spot.

## What the simulator leaves out

The simulator prices each GPU by the month, as if the cluster were kept for you, while real SageMaker Training bills by the second of each run; the 35% spot price applies either way, so the comparison between designs holds. A spot reclaim here gives no two-minute warning, and a checkpoint is saved every 10% of a run at no cost. When spot GPUs come back, real clusters may wait to get them; here a reclaimed share is simply gone until the test's chaos ends. Training on more than one GPU per run, data loading and GPU memory are not simulated.

The training runs are marked as GPU work, so a cheaper Spark cluster of CPU executors takes 30 times as long per run (a modelling choice) and misses the deadline: keep SageMaker Training. A training run like this one needs a GPU, so the statement asks you to keep SageMaker Training.

## Things to try

- Turn "Checkpoints" off in the reference and run both hidden tests. Compare the end of the job with the 1,300 s deadline.
- Set "Spot share" to 100% with checkpoints on and run "Spot GPUs run out for the rest of the night". Watch the runs that have nowhere to resume.
- Set "Spot share" to 90% and run the same test. Look at how close the job comes to the deadline.
