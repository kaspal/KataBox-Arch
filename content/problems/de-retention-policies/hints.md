## 1

A delete needs one day of its table, 0.4 GB. If nothing in the table says where a day starts, which files might hold rows from that day, and how much does the warehouse have to read to find them? During the run one delete arrives every second, and the instances scan 3 GB a second between them.

## 2

The instances share one scan rate, so every GB a delete reads is a GB the charts wait behind. Lay the table out so that each day's rows sit in files of their own. Then removing a day touches only that day's files, and the charts barely notice the run.

## 3

Keep the shape: Client → Go App Server → Snowflake with 3 instances → Apache Iceberg, and Airflow → Amazon SQS → Celery Workers → the same Snowflake. Set the Iceberg table's Partitioning to By day and its Stored data (TB) to 7.2.
