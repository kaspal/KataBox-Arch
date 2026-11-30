# Build Your Own Message Log

## The product

You run the event backbone of a payments company: one shared, partitioned message log. Account services append an event for every money movement on an account (a card payment, a transfer in, a fee), and a consumer group of ledger consumers reads the log and applies each event to the ledger database. The balance a customer sees in the app comes from that ledger.

The events of one account must be applied in order, so the log hands out one event per partition at a time, and a partition is read by one consumer of the group. That makes the partition count the log's real width: it is how many events can be applied at once, however many consumers you start. The log also has to decide what to do when a consumer goes silent. It keeps that consumer's partitions, and the events it was applying, until the consumer's session times out, in case it comes back.

An event must reach the ledger within a second. On payday two and a half times the usual events arrive, and that is also the day a bad deploy is most likely to crash the consumers.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 events/s (2,500/s on payday) |
| p95 latency (from append to applied in the ledger) | 1,000 ms or less (15 s while recovering from a crash) |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $1,900 per month |
| Lost events | None |

## The traffic

- **Append an account event and apply it to the ledger** (100%). An account service calls your Producer API, which appends the event to a Stream. A ledger consumer (a Worker on the Stream's consume edge) reads it, spends about 10 ms on it and writes it to a SQL ledger database. It keeps its slot, and the event keeps its partition, until the write is done. There are about a million active accounts.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal hour**: the traffic above, at peak.
- **Payday: two and a half times the events**: 2.5 times the traffic for 40 seconds.

One more test is hidden, and you see only its name: **The consumers crash and restart at the payday peak**. It allows a p95 of up to 15 s. Your design has to pass all three.
