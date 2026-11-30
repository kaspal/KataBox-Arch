# Editorial

## Where the time goes

The job is 900 equal tasks, and each one holds an executor for its whole life: about 2 s of feature work, 0.2 s of overhead, its read of the lake and a short write to S3. The feature work is fixed. The read is what the design decides.

The training set needs the last 90 days of a table that holds 730. With Partitioning at none (the default), the table has no idea which file holds which day, so each task reads its whole share of the table, 7,300 ÷ 900 ≈ 8.1 GB, and throws away the 640 days it doesn't need. At 0.5 GB/s that is about 16.2 s, plus about 65 files of 128 MB to open (about 0.16 s at 8 at a time). A task takes about 18.6 s, and the job about 900 × 18.6 ≈ 16,700 executor-seconds.

With Partitioning at day, the files are grouped by event date and a task opens only the 90 days it needs: about 8.1 × 90 ÷ 730 ≈ 1 GB, about 2 s to read, and 8 files. A task takes about 4.3 s, and the job about 3,900 executor-seconds: four times less, for a change that costs nothing.

Then the nodes. 32 executors turn 3,900 executor-seconds into about 120 s. Without partitioning, the same 32 need about 520 s: inside the nightly 900 s, far outside the urgent 225 s.

## The reference design

A Spark on EMR Batch Compute card with 8 nodes of 4 executors (32 executors) reads the Iceberg Lakehouse Table and writes the snapshot files to S3 Object Storage. The table's Partitioning is day, and its Stored data (TB) is 7.3, the table's real size (the default of 10 would bill 2.7 TB that don't exist).

It costs about $1,584 per month: $1,400 for the 8 nodes ($175 each), $172 for storing the table and $12 for S3. The nodes are billed for the whole month; the job uses them for a few minutes a night.

"Tonight's snapshot" finishes in about 125 s, against 900 s. The hidden test, "A model regression: retrain now, the snapshot is needed within 30 minutes", runs the same job and finishes it in about 125 s too, against 225 s.

Why 8 nodes: with 4 the job takes about 246 s and misses the urgent deadline. With 5 it takes about 198 s, inside 225 s but with little room.

Why day and not hour: the training set is 90 whole days, so grouping by hour opens the same files. The job takes about 125 s either way. Hourly partitions help a query that needs part of a day.

For the cost challenge, the search found a design that passes every test for about $1,058 (67% of the reference): the same table with 5 nodes (and Cloudflare R2 for the files), which finishes the urgent snapshot in about 198 s. The challenge is to reach 70% of the reference's cost.

## Why the first try breaks

A common first try leaves the table as it was created, with no partitioning, and runs the job on the same 8 nodes. Each night it reads the whole table, two years of events, to keep 90 days of them. It costs the same $1,584, and passes "Tonight's snapshot": the job finishes in about 540 s, inside the 900 s of the nightly window, with the nodes about 55% busy over the test.

The urgent snapshot fails. The job is the same, so it still takes about 540 s, more than twice the 225 s the team can wait. Each task spends about 14 of its 16 s of reading on days the training set doesn't use.

More nodes are the expensive way out. With 20 nodes the job finishes in about 225 s, right at the limit, for about $3,684 a month; with 24 nodes, about 188 s for about $4,384. Both are far over the $2,200 budget, and every night they still read 7,300 GB to keep 900.

The point is this: a batch job that needs a time range of a table should read only that range. Partition the table by the column the job filters on, and the job reads the days it needs instead of copying the whole history every time. Then the cluster is sized for the work that matters.

## What the simulator leaves out

A real Iceberg table also prunes with file statistics (each file's min and max dates), so even an unpartitioned table written in date order skips some files; here an unpartitioned table is read in full. Iceberg's time travel (reading the table as of a snapshot id), which makes a training set reproducible without copying it, isn't modelled; the job writes its snapshot to S3 instead. Spark's shuffle, the feature computation itself and the size of the output files aren't simulated: each task's work is a fixed 2 executor-seconds. A real EMR cluster can be started for the job and shut down after it, which bills only the minutes it runs; here the nodes are billed all month. Time is scaled: 1 simulated second stands for 8 real seconds.

## Things to try

- Set the first try's nodes to 20 and run the urgent snapshot. Compare the cost with the reference.
- In the reference, set Partitioning to hour. Why doesn't the job get faster?
- Lower the reference to 5 nodes, then 4. Where does the urgent snapshot stop fitting?
