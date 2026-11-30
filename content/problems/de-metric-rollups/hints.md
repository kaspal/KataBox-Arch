## 1

A 30-day panel read from raw points takes about 1.4 s and holds one of the database's 64 slots the whole time. How many slots do 11 of them a second keep busy? And what happens to the agents' writes, which need the same slots, when six times as many arrive?

## 2

A 30-day chart needs one value per minute, not one every 10 seconds. Add the points up as they arrive, one row per series per minute, and let the panels read those rows instead. A stream in front of the time-series database lets a processor write both: the raw points and the rollups.

## 3

Wire the App Server to publish the batches to Apache Kafka with 16 partitions. Apache Flink with 4 instances (16 slots) consumes it and writes both Grafana Mimir (raw points) and PostgreSQL (minute rollups). Wire the App Server to read the panels from PostgreSQL only.
