# Schema Evolution in a Stream

## The product

You run the data platform of a food delivery app. Every time an order changes state (accepted, cooking, picked up, delivered), the order service publishes an event to a Stream (Kafka). A tracking updater consumes the stream and writes each order's latest state to a NoSQL tracking table, which the customer app reads to show "Your rider is 3 minutes away".

The events are encoded with a schema, and the tracking updater decodes them with the version it was built with. The order service belongs to another team. They ship several times a day, and one day a release renames a field. Their service works, their tests pass, and they see no errors. Your consumer can't read the new events.

A consumer can't skip a record it can't read: it would drop an order's state change without knowing what it was. So it tries again, and again. A Stream hands each partition to one consumer slot at a time, in order, so every event behind that record in its partition waits.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 400 events/s |
| p95 time for an event to reach the tracking table | 2 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less (8% during a bad release) |
| Lost events | none |
| Budget | $2,400 per month |

## The traffic

- **Publish an order status change** (100%). The request may pass a load balancer and reaches the order service (your App Servers), which publishes the event to the Stream. A Worker consumes it and writes it to the NoSQL tracking table. The time is measured from the moment the order service receives the change until the tracking table has it.

The tracking updater spends about 0.1 s per event. A Stream gives each partition to one consumer slot at a time, so the Stream's Partitions cap how many events are worked on at once.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak.

One more test is hidden, and you see only its name: **A release of the order service writes a fifth of its events in a new format, and is rolled back after 20 s**. Your design has to pass both.

During that release, the order service may return errors for the events it couldn't publish (up to 8% of the test's requests): the other team notices errors and rolls back. What the tracking table must never do is fall minutes behind.
