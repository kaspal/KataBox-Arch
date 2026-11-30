# Editorial

## Where the load goes

At peak, 2,400 price checks arrive a second and about 100 demand events. The checks are the load, and they ask very few different questions: there are 3,000 areas, and an area's multiplier only needs to change every few seconds. Computing it again for every rider repeats the same count thousands of times.

In SQL that count costs about 20 ms. 2,400 checks a second at 20 ms keep about 48 connections busy on average; a PostgreSQL card has 100. When a concert ends, three times the checks arrive, and they need more connections than one card has.

Counting where the events arrive turns this around. About 100 events a second feed a one-minute count per area, refreshed every 10 seconds, and each price check becomes a cache read of a number that is already computed.

## The reference design

An AWS ALB sends the traffic to 2 Go App Servers. A price check reads the area's multiplier from a Dragonfly Cache used as a store. A demand event is published to an Apache Kafka Stream; an Apache Flink Stream Processor (2 instances) consumes it with a sliding window of 60 s and a 10 s slide, a watermark of 5 s and an allowed lateness of 60 s, and writes each area's result to the Dragonfly Cache. It costs about $482 per month: $153 for Kafka, $140 for Flink, $140 for the App Servers, $25 for the ALB and $24 for Dragonfly.

On "A normal Friday evening" the p95 is about 23.6 ms, with no errors and no lost events. Flink is about 2% busy, even though a sliding window does six times the work per event (60 s ÷ 10 s): 100 events a second is very little for it.

"The stadium's cell network is overloaded" sends ten times the events from weak phones. Fewer than 0.1% of the windowed events are late. The p95 rises to about 5.2 s, because the events, measured to their window's result, are now a larger part of the traffic; the test allows 30 s.

"A concert ends: three times the price checks" triples the traffic from 20 s, for 30 s, and makes the popular areas hotter (Zipf 1.4). Every check is still one cache read: the p95 stays at about 23.6 ms, with no errors, and the App Servers are about 28% busy.

Props changed from their defaults:
- **Window: sliding** (default none). A one-minute count, refreshed every 10 s (the default window length and slide), keeps the price within the 10 seconds the statement allows. A tumbling 60 s window updates the price once a minute, and its results come up to 65 s after an event: in the weak-signal test that design's p95 is about 30.05 s, just over the limit.
- **Allowed lateness: 60 s** (default 0). It matches the weak phones' p99 delay of 60 s. With 0, between 3% and 10% of the windowed events are late even on a normal evening, because the weak phones' median delay of 8 s is past the 5 s watermark. With 20 s, the weak-signal test leaves between 1% and 3% late, over the limit.
- **Dragonfly instead of Redis.** When a slide ends, every area's result is written at once. Redis serves one command at a time and drops part of each burst from its queue: the design still passes, with about 0.001% errors, but it drops thousands of writes in each test. Dragonfly is multi-threaded, at the same price, and takes the bursts without drops.

For the cost challenge, a proof design costs about $186, 38% of the reference. It keeps the same shape and window settings with 1 App Server, a 0.5 GB Dragonfly Cache, a single Flink instance and Amazon Kinesis with 1 shard instead of Kafka: about 100 events a second need very little, and Kinesis bills per shard. The reference keeps Kafka and two of each for headroom and for losing one instance.

## Why the first try breaks

A common first try keeps everything in PostgreSQL: the same ALB and App Servers, a Flink job without a window that copies each event into the database, and price checks that count the last minute of the area in SQL. It costs about $718 and passes both visible tests: on a normal evening the p95 is about 73 ms, and the database is about 62% busy.

When the concert ends, three times the checks each spend about 20 ms on the same database. The database is about 80% busy over the test and full during the spike, the App Servers wait on it until their slots run out (about 81% busy), and about 34.7% of all requests fail, with a p95 of about 322 ms.

Adding a read replica and 4 App Servers passes, but costs about $1,118, over the budget. And every one of those reads still recomputes a number that changes every few seconds.

The point is this: when many people read a value that a few events change, compute it once per change, where the events arrive, and serve the result as a plain read. A window gives the count a shape (the last minute, refreshed every 10 s) and the allowed lateness decides how long it waits for slow phones.

## What the simulator leaves out

The multiplier itself, a function of demand and free drivers, isn't computed: the simulator counts events per area and times the writes. Real surge systems also smooth the multiplier over neighbouring areas and over time, so it doesn't jump. A late event's update is written with the next result and isn't timed or billed on its own. The SQL count is a fixed time per query; a real one grows with the area's traffic. Riders and drivers in the simulator are just requests: matching and booking are in Ride Sharing.

## Things to try

- Set the window to tumbling and run "The stadium's cell network is overloaded". Compare the p95.
- Set the allowed lateness to 0 and run "A normal Friday evening".
- Switch the cache to Redis and look at its drops in each test.
