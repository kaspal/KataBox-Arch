# Editorial

## Where the load goes

On a normal evening the pipeline is simple. 400 events a second, about 0.1 s of work each in the tracking updater, so about 40 to 55 events are in work at any moment. A Stream gives each partition to one slot at a time, so the Partitions and the consumer slots are sized together, with room to spare.

The hidden test is not about load. From 20 s to 40 s, a fifth of the order service's events (about 80 a second) are written in a schema the tracking updater can't read. Each one reaches the head of its partition and stays there: the consumer retries it forever, and every event behind it waits. With 80 bad events a second spread over the partitions, every partition holds one within seconds. The rollback at 40 s stops new bad events, but it can't take back the ones already in the log.

And the order service sees nothing. Its publishes succeed. The team that made the change has no signal that anything is wrong; the only symptom is a tracking table that stops moving.

## The reference design

An AWS ALB sends the traffic to 2 Go App Servers (the order service). They publish to an Apache Kafka Stream with 96 Partitions and **"Check schemas at publish (schema registry)" on**. 12 Celery Workers (96 slots, one per partition) consume it and write each event to an Amazon DynamoDB tracking table. It costs about $1,813 per month: $840 for the Workers, $655 for DynamoDB (billed per write), $153 for Kafka, $140 for the App Servers and $25 for the ALB.

On a normal evening an event reaches the tracking table in about 0.29 s at p95, and the Workers are about 55% busy. With 64 Partitions and 8 Workers the p95 is the same, but the Workers are about 83% busy, with little left for a busy evening; 96 keeps them near half.

During the bad release, the schema registry refuses each incompatible event at publish. The order service gets an error for it at once: about 4.5% of the test's requests fail, under the 8% the test allows, and they fail where the change was made. No unreadable event enters the stream, so no partition stops: the p95 stays at about 0.29 s, and once the release is rolled back at 40 s the errors stop too. The refused events are counted as errors, not lost: the order service knows it didn't publish them and can send them again once it is fixed.

The schema registry is what makes a producer's change a producer's problem. In a real setup, the registry also holds the compatibility rule (backward, forward or full): a new field with a default passes, a renamed or removed field is refused. Every team keeps shipping on its own schedule, and only an incompatible change is stopped, at the door.

For the cost challenge, a proof design comes in at 77% of the reference's cost, under the 80% target. It keeps the 96 Partitions and the schema check, with 1 App Server and 7 Workers (56 slots), which runs the consumers hotter.

## Why the first try breaks

The first try is the same design without the schema check. It costs the same $1,813 and passes "A normal evening" with the same 0.29 s p95.

"A release of the order service writes a fifth of its events in a new format, and is rolled back after 20 s" breaks it. Every bad event is accepted by the stream. Within seconds every partition is stuck behind one, the Workers fall to about 13% busy over the test (they keep retrying records they can't decode), and DynamoDB bills about $154 a month instead of about $629, because almost nothing reaches it. The p95 reaches about 66 s, the most the simulator measures: events published after 20 s wait until the end of the test and are counted at their age. The order service saw no errors at all (0%), so in a real company nobody would roll it back for a while.

More consumers don't help. With 384 Partitions and 48 Workers (about $4,333 a month), the p95 is still about 66 s: more partitions only means more partitions to block.

The point is where the failure shows. Without a check, an incompatible change is accepted silently and breaks someone else's pipeline. With one, it fails at publish, in the producer's own error rate, during their own deploy.

## What the simulator leaves out

There is no schema registry card: the check is a setting on the Stream, and it costs nothing here. A real registry is a service with its own latency (clients cache schemas, so usually a few milliseconds the first time) and its own availability. The compatibility rules aren't simulated; the test simply marks a share of events as incompatible. A real consumer could also be redeployed with the new schema, or route unreadable records to a dead-letter topic by hand; both need someone to notice first, and a dead-letter topic would leave the tracking table without those state changes. Whether the tracking table's contents are right is not judged.

## Things to try

- Turn the schema check off on the reference and run the hidden test: same design, same cost, a stream that stops.
- Give the first try 384 Partitions and 48 Workers and run the hidden test again.
- With the check on, compare the errors in the hidden test with its 8% limit, and think about what the other team would see on their dashboards.
