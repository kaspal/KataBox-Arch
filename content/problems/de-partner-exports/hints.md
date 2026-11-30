## 1

Add up the night. 600 files, about 2 s of work each, plus the overhead and the upload of every file: done one after another, that is most of the 30 minutes already. Now picture a night when every upload takes 2 s longer. How many times does the script pay those 2 s, and where does that leave the deadline?

## 2

The partners' files don't depend on each other: any file can be built while another one is uploading. A Batch Compute job splits the work into tasks and runs as many at once as it has executors, so the time is roughly the total work divided by the executors. A node already has 4 vCPUs; the script uses one.

## 3

An Airflow Scheduler wired with HTTP to an Apache Spark on Amazon EMR Batch Compute card with 1 instance and 4 executors per node (the default), wired with Query to an Amazon S3 Object Storage card.
