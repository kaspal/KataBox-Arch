## 1

The usage events are on time; the processor isn't always. If the job stops for an hour, where do the events of the hour that was running wait, and when does their window close? What happens to an event that reaches its window after that?

## 2

There are two knobs, and they cost different things. A longer Watermark delay holds every window open longer, so every invoice line comes later: a watermark long enough to cover an hour-long outage breaks the 50 s target on a normal day. The Allowed lateness costs nothing on a normal day: a closed window still takes updates for that long, and only the events that need it wait. Size it for the longest outage you plan for, plus time to catch up.

## 3

An AWS ALB in front of 2 Go App Servers publishing to an Apache Kafka Stream with 8 Partitions. An Apache Flink Stream Processor with the default 2 instances and 4 slots each consumes it: Window Tumbling, Window length 30 s, the default Watermark delay of 5 s, and an Allowed lateness of 60 s (two real hours). Wire it to a PostgreSQL SQL Database with a Query edge.
