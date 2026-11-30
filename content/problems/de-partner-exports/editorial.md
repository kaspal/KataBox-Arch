# Editorial

## Where the time goes

The export is 600 independent files. Each one costs its work (about 2 executor-seconds on average, 1,200 in all), the Batch card's task overhead (0.2 s, so 120 s over the night), a little noise, and its upload to Object Storage (about 50 ms). Done one after another, that adds up to about 1,370 s: 23 minutes of a 30-minute window. It fits, with about 7 minutes to spare.

Those 7 minutes are the problem. Anything that costs a little per file costs it 600 times in a row. On a night when every upload takes 2 s longer, the serial export needs 600 × 2 s = 1,200 s more, and the partners collect half-empty folders at 06:00.

The files don't depend on each other, so the job can build several at once. With the work spread over parallel tasks, the job's length is about the total work divided by the executors, and a per-file delay is divided the same way.

## The reference design

An Airflow Scheduler wired with HTTP to an Apache Spark on Amazon EMR Batch Compute card with 1 instance and 4 executors per node (the default executors; the instance count is changed from its default of 4 to 1), wired with Query to an Amazon S3 Object Storage card. It costs about $199 per month: $175 for the Batch node, $20 for the scheduler and $4 for the uploads.

"A regular night" finishes in about 348 s, under 6 minutes of the 30. "Partner storage is slow tonight: each upload takes 2 s longer" adds 1,200 s of waiting, but four tasks wait at once, so the job finishes in about 652 s, still under 11 minutes. The biggest partner's file, about 25 s of work, never sets the pace: the other three executors keep going while it runs.

Why 1 node and not the default 4? One node already has 4 vCPUs, and 4 parallel tasks give the slow night a margin of almost 20 minutes. The default 4 nodes (16 executors) would cost $700 a month for the Batch card alone, over the budget, to save minutes nobody needs.

There is no cost challenge for this problem: the cheapest design the search found that passes every test costs 90% of the reference, not under the 80% a challenge needs.

## Why the first try breaks

The first try keeps today's script: a Batch card with 1 node and 1 executor per node. It costs the same $199 a month, because the machine is the same; it just uses one of its four vCPUs. It passes "A regular night" in about 1,370 s, with the Batch card busy 72% of the test.

"Partner storage is slow tonight: each upload takes 2 s longer" breaks it. Every one of the 600 uploads waits 2 s more, one after another, 1,200 s more in all. At 1,800 s it is still writing files, and the job fails its deadline (an SLO Breach). The machine isn't the problem: three of its four vCPUs are idle the whole night.

Other first tries:

- **Two executors.** 1 node with 2 executors finishes a regular night in about 687 s and the slow night in about 1,300 s: it passes, with 8 minutes to spare. Three executors finish the slow night in about 868 s.
- **More machines, one file each.** 4 nodes with 1 executor each cost about $724 a month, over the budget: four machines doing what one can.

## What the simulator leaves out

Reading each partner's sales is part of the task's work here, not a separate call to a database or warehouse. A real export also has to handle a partner whose file fails: the simulator retries a task whose upload fails, while a real job may need to send a partner a late file, or mark it as incomplete. The upload slowdown is a flat 2 s added to every write; real storage throttling comes and goes, and often hits some prefixes more than others. Real exports often also write a marker file (a `_SUCCESS` object) when a partner's folder is complete, so the partner never reads a half-written file. The monthly cost assumes the Batch node runs all month; a real nightly job can run on a cluster that starts at 05:30 and stops when it is done.

## Things to try

- Set "Executors per node" on the reference to 1 and run the hidden test: the same machine, now one file at a time.
- Try 2 executors: it passes, but compare its slow night (about 1,300 s) with the reference's (about 652 s).
- Work it out before you run it: with 4 executors, how much longer could each upload take before the reference misses 1,800 s?
