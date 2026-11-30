## 1

Two things run out in a warehouse: slots and scan rate. A small tile scans almost nothing, but it holds a slot for at least the 300 ms overhead. Count both for the normal day: how many slots are busy at once, and how many GB a second arrive? Then multiply by three.

## 2

Most tiles repeat a query that already ran since the last load. Make sure the warehouse answers those from its result cache. For the slots, Concurrency per instance lets one instance run more queries at once without costing more; the scan rate grows only with instances. The largest merchant's tiles are few but heavy: they need scan rate, not slots.

## 3

One Snowflake Data Warehouse with 2 instances, Concurrency per instance 32 and the Result cache on, behind 2 Go App Servers and an AWS ALB.
