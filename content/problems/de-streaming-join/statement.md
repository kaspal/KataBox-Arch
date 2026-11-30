# Streaming Join (Orders × Payments)

## The product

You run the order pipeline of an online marketplace. An order can't be packed until it is paid, so the warehouse teams work from a stream of paid orders. Two streams feed it: orders, from the shop, and payment confirmations, from the payment providers. A stream processor (Apache Flink) joins them by order id in event-time windows: a window collects the orders placed in it and the payments for them, and when the window closes it emits each order with its payment. An order whose payment arrives after its window has closed, and after any allowed lateness, misses the join: it is sent to the manual review queue as "unpaid", and a person has to check it by hand.

Most payments are cards, confirmed within a second or two. A small share are paid with a digital wallet, whose confirmations come much later: often tens of seconds, sometimes minutes. Marketing is planning a wallet promotion.

The warehouse needs a paid order within 45 s of the order. Manual review can take at most 1% of the records.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 5,000 events/s (orders and payments) |
| p95 time from an event to the join's result | 45 s or less |
| Records that miss the join (late) | 1% or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost events | none |
| Budget | $1,200 per month |

## The traffic

Every event may pass a load balancer, reaches your App Servers, goes into a Stream and is joined by a Stream Processor. It is measured until the join emits its result. Each event carries the time of its order (its event time), and reaches you some time after it (its delay).

- **An order is placed** (50%): delay about 0.1 s at the median, 1 s at p99.
- **A card payment is confirmed** (49.7%): delay about 0.8 s at the median, 6 s at p99.
- **A wallet payment is confirmed** (0.3%): delay about 20 s at the median, 180 s at p99.

How the Stream Processor behaves here:

- Set **Window** to `tumbling`. An event joins the window of its event time. The window's results are emitted when it closes: its end plus the **Watermark delay** (5 s by default). Keep the watermark at 5 s.
- An event that arrives after its window closed still updates the join if it is within the **Allowed lateness** (0 s by default); otherwise it is late: it misses the join.
- The join keeps every open order in its state: about **32 KB per order** (the order with its items and its payment events). Set **State per key** to 32 KB. When the state of a window (orders in it × 32 KB) is larger than **Memory** × **Instances**, the processor spills to disk, and every event takes 4 times longer.
- A slot handles about 800 events a second here, and a Stream hands out one event per partition at a time, so the Stream's **Partitions** cap the slots that can work.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A wallet promotion: 30 times the wallet payments** and **A flash sale: 3 times the orders and payments for 40 s**. Your design has to pass all three.
