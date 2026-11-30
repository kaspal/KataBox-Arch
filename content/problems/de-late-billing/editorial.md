# Editorial

## Where the load goes

All numbers are in simulated time: 1 s stands for 2 real minutes, so an hourly window is 30 s.

On a normal day nothing is late. Usage events reach the Stream about 0.1 s after the call, and a window waits for its watermark (the default 5 s, 10 real minutes) before it closes. An event from the start of an hour waits for the rest of the hour plus the watermark for its invoice line, so the p95 is about 33 s, against a 50 s target. Fewer than 0.02% of the events are late, even with no allowed lateness at all.

The hidden test is about the pipeline, not the traffic. At 25 s, five minutes before the end of the first hour, a Flink node fails, and the job is back at 55 s, an hour later. The events keep arriving and wait in the Stream: 2,000 a second for 30 s, about 60,000 of them, none lost. But the first hour's window closes at 35 s, while the job is down. When the job is back, every event of that hour still in the Stream reaches a window that has already closed.

What happens to them is the Allowed lateness. With 0 they are late, left out of the invoice: calls the company served and never bills.

## The reference design

An AWS ALB sends the traffic to 2 Go App Servers (the metering service), which publish to an Apache Kafka Stream with 8 Partitions. An Apache Flink Stream Processor with the default 2 instances and 4 slots each (8 slots, one per partition) consumes it, with Window Tumbling, Window length 30 s (one hour), the default Watermark delay of 5 s and **an Allowed lateness of 60 s (two real hours)**. It is wired to a PostgreSQL SQL Database for the invoice lines. It costs about $718 per month: $260 for PostgreSQL, $153 for Kafka, $140 for the App Servers, $140 for Flink and $25 for the ALB.

On a normal day the processor is about 31% busy and the p95 time to an invoice line is about 33 s, with no late events. The allowed lateness changes nothing on a normal day: no window waits for it, and no invoice line comes later.

When the node fails, the backlog waits in the Stream, and when the job is back the processor works through it. The first hour's window is closed, but it still takes updates for 60 s after closing, until 95 s: each of its events updates its invoice line as it arrives. Nothing is late, and the p95 stays at about 33 s.

How long must the allowed lateness be? Long enough for the longest outage you plan for, plus the catch-up. Here 20 s (40 real minutes) is not enough: the test still fails on late events. 30 s passes. The reference uses 60 s, so a slower restart or a longer catch-up still lands inside it.

8 Partitions instead of the default 6 give each of the processor's 8 slots its own partition, so all of them work through the backlog after the restart.

For the cost challenge, a proof design comes in at 44% of the reference's cost, under the 50% target. It keeps the same window settings and the 8 Partitions, runs 1 App Server and 1 Flink instance, and leaves out the load balancer and the SQL Database, which the simulator doesn't write to. A real pipeline still needs somewhere to put the invoice lines.

## Why the first try breaks

The first try is the same design with the default Allowed lateness of 0. It costs the same $718 and passes "A normal day": the same 33 s p95, and fewer than 0.02% late events. On a normal day nothing tells it apart from the reference.

"A processor node fails and the billing job is back an hour later" breaks it. Every event of the first hour that is still in the Stream when its window closes is dropped from the invoice when the job is back: about 10.4% of the test's windowed events are late, against a limit of 0.1%. Nothing is lost and nothing failed; the invoice is simply short, and the test fails as an SLO breach.

The tempting fix is the watermark: wait longer before closing each hour. It doesn't work here. A Watermark delay of 20 s (40 real minutes) already puts the normal day's p95 at about 48 s, close to the 50 s target, and still misses events in the outage. At 24 s the normal day itself fails, at about 52 s. Covering an hour-long outage with the watermark would delay every customer's invoice line by an hour, every hour, to protect against a failure that happens a few times a year. The allowed lateness costs nothing until it is needed, and then only the events that need it wait.

## What the simulator leaves out

Time is scaled 120 times shorter, as the statement says; the ratios between the window, the outage and the lateness are what matter. The processor's writes to the invoice database are not sent; a late event's update to its invoice line is not billed or timed. Keeping a window open for its allowed lateness costs state in a real processor (here the state doesn't grow with it), and a real invoice process also has a hard close after which corrections become credit notes. Replaying events after a restart can count them twice unless the invoice writes are idempotent; duplicates are not judged in this problem. Whether the totals are right is not judged either: only the late events are counted.

## Things to try

- Set the reference's Allowed lateness to 20 s and run the hidden test, then 30 s.
- On the first try, raise the Watermark delay to 20 s and then 24 s, and watch the normal day's p95.
- Move the outage in your head: if the node failed at the start of an hour instead of near its end, which window would be at risk?
