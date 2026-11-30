## 1

The training set needs 90 days. The table holds 730. With the table's default partitioning, how much of it does each task read to find those 90 days, and how long does that take at 0.5 GB/s?

## 2

Partition the table by day: a task then reads only its share of the 90 days, about 1 GB instead of 8.1 GB. Add up a task's time (2 s of work, 0.2 s of overhead, its read, a short write) and multiply by 900 tasks: that is the executor-seconds the job needs. Divide by the 225 s the urgent snapshot allows, and leave room.

## 3

Set the Iceberg Lakehouse Table's Partitioning to day (and Stored data (TB) to 7.3). Run the job on a Spark on EMR Batch Compute card with 8 nodes of 4 executors (32 executors), which reads the table and writes the snapshot files to an S3 Object Storage card.
