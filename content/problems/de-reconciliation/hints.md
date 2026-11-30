## 1

Find the job's critical path. It ends when its last task ends, and one task is about 391 executor-seconds on its own. On an ordinary night that fits in 720 s. How long is the window when the file comes four hours late, and how many nodes would it take to fit that one task into it?

## 2

No number of nodes shortens a single task: the big merchant's task runs on one executor whatever the cluster size, so a bigger cluster mostly sits idle while it finishes. Split it instead. "Salting (split hot tasks)" cuts each of the biggest tasks into equal pieces on different executors. Once no task is longer than a few dozen seconds, the job takes about its total work divided by the executors, and the cluster size starts to matter again.

## 3

An Apache Spark on Amazon EMR Batch Compute card with 8 instances (32 executors) and "Salting (split hot tasks)" at 16, wired with Query to an Amazon S3 Object Storage card and with Query to a Snowflake Data Warehouse card. It finishes in about 150 s.
