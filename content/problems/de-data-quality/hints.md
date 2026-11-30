## 1

The checks look at one day, but how much of the table does each task actually read? Work out the job's reading with the table as it is, and how long one task holds its executor for it.

## 2

With Partitioning `none`, every task reads its 1/200 share of the whole year: 4,380 GB ÷ 200 ≈ 22 GB, about 44 s at 0.5 GB a second, for 2 s of checks. On 16 executors the job then takes about 10 minutes: inside 15, not inside 5. More nodes would buy time at a price; reading less is free.

## 3

Set the Apache Iceberg Lakehouse Table's Partitioning to `day` (and Stored data to 4.4 TB). Each task then reads 0.06 GB instead of 22 GB. Keep the Airflow Scheduler and an Apache Spark on Amazon EMR Batch Compute card with its 4 default nodes of 4 executors, wired to the table with a Query edge.
