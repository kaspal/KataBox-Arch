## 1

List every card that stores a raw ride event: the stream it is published to, and the lake it is written to. Each of those must sit in a Region tagged `eu`. Then find the one card the group insists on keeping in the US. What has to travel between the two, and what must not?

## 2

Don't copy the events to the central Region and aggregate them there: the copy is the violation. Run the whole raw pipeline in an EU Region, and run the hourly rollup there too, next to the lake. The rollup's tasks then write only the city KPIs across to the warehouse in the US. Size the Stream Processor for the evening peak: about 2,000 events a second, each holding a slot for about 60 ms, and give the stream more partitions than there are slots.

## 3

A Client calls an AWS ALB in a Region tagged `eu`, in front of 2 Go App Servers that publish to an Apache Kafka Stream with 256 partitions. An Apache Flink Stream Processor with 40 instances consumes it and writes with Query to an Apache Iceberg Lakehouse Table, all in that Region. An Apache Spark on Amazon EMR Batch Compute card with 1 instance, in the same EU Region, is wired with Query to the lake and with Query to a Snowflake Data Warehouse in a Region tagged `us`. The Client also calls an AWS ALB in the US Region, in front of 2 Go App Servers wired with Query to the warehouse.
