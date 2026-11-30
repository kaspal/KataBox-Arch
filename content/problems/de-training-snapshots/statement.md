# Training-Set Snapshots

## The product

Your company trains a model that predicts which customers are about to cancel. Every night the machine learning team retrains it on the last 90 days of customer events, and to do that they need a training set: a snapshot of those 90 days, turned into features and written as files to Object Storage. The snapshot is kept, so that any model can later be traced back to exactly the data it learned from.

The events live in a lakehouse table, an Apache Iceberg table on object storage that every team reads. It holds two years of events: about 10 GB a day, 7,300 GB in all, written in files of 128 MB. Each event carries the date it happened.

You run the Batch Compute job that builds the snapshot. It has to be ready before the nightly retrain starts. And sometimes it is urgent: when a model in production starts making bad predictions, the team retrains at once, and then they need a fresh snapshot within 30 minutes.

## What you must meet

| Goal | Target |
| --- | --- |
| Tonight's snapshot | ready within 2 hours of its start (900 s in the simulation) |
| An urgent snapshot | ready within 30 minutes of its start (225 s in the simulation) |
| Errors | 0.1% or less of the tasks fail |
| Budget | $2,200 per month |

Time in this problem is scaled: 1 simulated second stands for 8 real seconds.

## The traffic

- **Build the training set from the last 90 days** (a job). It starts at 0 s and splits into 900 tasks of equal size, each covering a 900th of the table. Each task waits for a free executor and holds it while it runs: about 2 executor-seconds of feature work (each run varies a little, up to about 1.5 times at worst), plus the task overhead of 200 ms, plus its read of the Lakehouse Table, plus its write of the finished files to Object Storage. The job finishes when its last task does.

How much a task reads depends on the table's **Partitioning**:
- **none**: the table is one big set of files, so to find its 90 days a task reads all of its share of the table, about 8.1 GB.
- **day**: the files are grouped by event date, so a task reads only the days its query needs (at least one day), about 1 GB of its share.
- **hour**: the files are grouped by hour; a task reads only the hours it needs.

A task reads the lake at about 0.5 GB/s, plus about 20 ms to open each file, 8 files at a time.

A Batch Compute node is an m5.xlarge-class machine with 4 vCPUs, so keep "Executors per node" at 4: the number of nodes is what you size. More executors per node are billed as a bigger machine, in proportion. Parallel tasks = nodes × executors per node. The nodes are billed for the whole month, whether the job runs or not.

## The tests

One test is visible. You can run it as often as you like:

- **Tonight's snapshot**: the job runs once, and must finish within 900 s.

One more test is hidden, and you see only its name: **A model regression: retrain now, the snapshot is needed within 30 minutes**. Your design has to pass both.
