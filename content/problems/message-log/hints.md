## 1

How many events are being applied at the same moment on payday? Each one holds a partition until its ledger write is done. Compare that number with the Stream's partition count, and then with the number of consumer slots you drew. Which of the two limits you?

## 2

Consumers beyond the partition count sit idle, so raise the partitions first, then give the consumers enough slots to fill them. Then think about the crash: when the consumers come back, the events they were holding still keep their partitions until the session timeout runs out. At the payday peak that is a large part of the log's width, gone for 45 seconds by default.

## 3

A Kafka Stream with 96 partitions and a session timeout of 10 s. Four Celery Worker cards as ledger consumers, each with 3 instances (8 slots each) and a service time of 10 ms, all writing to one PostgreSQL ledger. A Go Producer API in front of the Stream.
