# Editorial

## Where the load goes

All numbers are in simulated time: 1 s stands for 30 real seconds. The job is 3,200 executor-seconds of work in 2,000 tasks. If it were even, 32 executors would do it in about 100 s plus the task overhead. It isn't even. The task sizes follow the merchants' transactions (a Zipf skew of 1.0 over 2,000 merchant groups), so the ride-hailing platform's task is 3,200 ÷ 8.18 ≈ 391 executor-seconds, and the next ones are about 196, 130 and 98 s.

One task runs on one executor. However big the cluster, the job can't end before that 391 s task, times its noise, plus the time it waited for an executor. On an ordinary night that is fine: 720 s is almost twice the hot task. When the settlement file is four hours late, the window is 240 s, and the hot task alone is longer than that. No cluster size changes this; only the task's size does.

## The reference design

An Apache Spark on Amazon EMR Batch Compute card with 8 instances and 4 executors per node (32 executors) and **"Salting (split hot tasks)" at 16**, wired with Query to an Amazon S3 Object Storage card (the settlement file and the ledger extract) and with Query to a Snowflake Data Warehouse card (the results). It costs about $1,784 per month: $1,400 for the 8 nodes, $381 for Snowflake, which bills only while it is awake to take the writes, and $3 for S3.

Salting at 16 splits each of the 20 biggest tasks (the top 1%) into 16 equal pieces. The ride-hailing platform's task becomes 16 pieces of about 24 s, and no task in the job is longer than that. The job's length is now its total work divided by the executors: it finishes in about 150 s, on an ordinary night and when the file is late alike, about 63% of the late window and a fifth of the ordinary one.

Why 8 nodes? Once the job is even, nodes shorten it again. With 6 nodes and the same salting it ends in about 194 s, passing but with only 46 s to spare on the late night. Why 16 pieces? With salting at 4 the hot task becomes 4 pieces of about 98 s, and with 8 nodes the job ends in about 229 s, a few seconds from the 240 s deadline. Sixteen pieces of about 24 s leave the work evenly spread.

For the cost challenge, a proof design comes in at 63% of the reference's cost, under the 65% target. It keeps salting at 16, runs 5 nodes, and writes the results to a ClickHouse Data Warehouse instead of Snowflake. What it gives up is the margin on the late night.

## Why the first try breaks

A common first try sees a job that runs long and buys a bigger cluster: 10 nodes (40 executors), no salting. It costs about $2,333 per month ($1,750 for the nodes and about $580 for Snowflake, which stays awake longer while the long task finishes) and passes "An ordinary night": the job ends in about 410 s against 720 s. Most of the cluster is idle for most of that time: every small task is done early, and the job waits for one executor.

"The settlement file arrives four hours late, and the bank's cut-off doesn't move" breaks it. The job is the same, about 410 s, and the deadline is 240 s. It fails on every seed as an SLO breach.

More nodes don't touch the cause. The same unsalted job on 8 nodes ends in about 416 s, so the two extra nodes the first try paid $350 a month for saved about 6 s. The hot task is 391 s whatever the cluster, and even its luckiest run is far over 240 s.

## What the simulator leaves out

Time is scaled 30 times shorter, as the statement says; the ratios between task sizes and the deadline are what matter. The job's skew is fixed: every test runs the same data, so the hidden test shortens the window instead of making the data hotter. Salting is a setting here; in a real join it means adding a random salt to the hot merchant's rows on the big side, copying the matching ledger rows once per salt value, and combining the partial results again, which costs extra shuffle and memory the simulator doesn't charge. The simulator splits exactly the biggest 1% of tasks; a real job has to find its hot keys first, from table statistics or with adaptive query execution. The monthly cost assumes the cluster runs all month; a real nightly cluster can be shut down during the day. Whether the matches are right is not judged.

## Things to try

- Set the reference's salting to 1 and run the hidden test: the same 8 nodes end in about 416 s.
- Try salting at 4 and compare the late-night time (about 229 s) with the reference's.
- Give the first try 12 nodes and watch how little the ordinary night's time moves.
