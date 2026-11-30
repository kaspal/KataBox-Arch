# Editorial

## Where the time goes

A join in event-time windows has to choose how long to wait for the other side. It emits a window's results when the window closes, at its end plus the watermark, so the window length and the watermark delay every order. Anything that arrives after that, and after the allowed lateness, misses the join.

Orders and card payments arrive within a few seconds of their order's time, so any window catches them. Wallet payments arrive about 20 s late at the median and up to 180 s at p99. With a window of 5 s and a watermark of 5 s, a payment has between 5 s and 10 s to arrive: almost every wallet payment misses. While wallets are 0.3% of the events that stays under the 1% limit. During the promotion, 30 times the wallet payments make them about 8% of the events, and most of those are late.

There are two ways to wait longer, and they cost different things. A longer window (or watermark) holds back every result: a window of 180 s would put every paid order more than 3 minutes behind, far past the 45 s target, and it keeps 180 s of orders in state. Allowed lateness keeps a closed window's results open to updates: the order is emitted on time, and a late payment updates it when it arrives. Only the late events wait.

State is the other limit. A window holds the orders placed in it: 2,500 a second × 10 s = 25,000 open orders × 32 KB ≈ 0.76 GB, far under 8 instances × 8 GB. A window of 600 s would hold 1.5 million orders, about 46 GB, and spill to disk, which makes every event 4 times slower.

## The reference design

An AWS ALB sends the events to 2 Go App Servers, which publish them to an Apache Kafka Stream with 32 partitions. An Apache Flink Stream Processor with 8 instances (32 slots, one per partition) joins them with Window `tumbling`, Window length 10 s, Watermark delay 5 s, Allowed lateness 300 s and State per key 32 KB, with the default Memory of 8 GB. This costs about $878 per month: $25 for the ALB, $140 for the App Servers, $153 for Kafka and $560 for Flink.

On a normal evening the p95 from event to the join's result is about 14.2 s (up to 10 s waiting for the window to end, plus the 5 s watermark), and the processor is about 20% busy. The allowed lateness of 300 s is more than the wallet p99 of 180 s, so almost nothing is late.

"A wallet promotion" multiplies the wallet payments by 30. They are still late for their windows, but each one updates its order when it arrives: the late rate is about 0.007%, against a limit of 1%, and the p95 stays at about 14.2 s.

"A flash sale" sends 3 times the events, 15,000 a second, from 20 s to 60 s. 32 slots at about 800 events a second each take up to about 25,600: the processor is about 37% busy at the peak, and the p95 doesn't move.

For the cost challenge, the search found a design at about 68% of the reference's cost ($598): the same settings with 4 Flink instances (16 slots). The target is 70% of the reference's cost.

## Why the first try breaks

A common first try has the same cards and the same capacity, but a small window: Window `tumbling` with a Window length of 5 s and no allowed lateness ("payments come within seconds"). It costs the same $878 and passes "A normal evening": the results are even faster, a p95 of about 9.5 s, and about 0.47% of the events are late, under the 1% limit. Nothing shows that almost every wallet payment is being sent to manual review.

During the wallet promotion the wallet payments are 30 times more, and the late rate jumps to about 6.1%, six times the limit (verdict "SLO breach"): thousands of paid orders flagged unpaid, and a review queue that can't keep up. The flash sale doesn't break it: the problem is not capacity but how long the join waits.

The point is this: in a streaming join, the slow side decides how long you wait, and the right tool is the one that makes only the slow events wait. Read the delay distribution of each stream, cover the slow side's tail with allowed lateness, keep the window short for freshness, and check that the window's state fits in memory.

## What the simulator leaves out

The simulator doesn't pair the records: it decides for each event whether its window was still open, so "late" here means "missed the join". Allowed lateness costs no memory here, while a real processor keeps a window's state until its lateness ends; with 300 s of lateness a real job would hold more state than the window alone, which is worth checking against the memory. A real join would also more often be an interval join (an order joined with payments within some minutes of it) than a tumbling window. The delays are drawn from a fixed distribution; a provider outage that holds every confirmation back for minutes isn't modelled. The manual review queue isn't simulated: it is where the late events go.

## Things to try

- Give the first try an Allowed lateness of 300 s and run the promotion again: the small window stops sending wallet payments to review.
- Build the challenge design (4 Flink instances) and run the flash sale: compare how busy the processor is with the reference's 37%.
- Work out the state of a 600 s window (1.5 million orders × 32 KB) and compare it with Memory × Instances.
