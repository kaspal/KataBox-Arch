## 1

Follow one wallet payment. Its order's window closes at the window's end plus 5 s. When does the payment arrive, and what happens to it then? Then ask what a longer window would cost you in freshness and in state.

## 2

A wallet payment arrives about 20 s after its order at the median and up to 180 s at p99. A small window misses almost all of them: fine while wallets are 0.3% of the events, not when they are 30 times more. A window long enough to wait for them breaks the 45 s target and holds many more open orders in state. Allowed lateness lets a late payment update a window that already closed, without delaying the other results. For capacity: 5,000 events a second at about 800 per slot is about 6 busy slots, and 3 times that during the sale.

## 3

Keep the ALB, 2 Go App Servers and an Apache Kafka Stream with 32 partitions. Use an Apache Flink Stream Processor with 8 instances (32 slots), Window `tumbling`, Window length 10 s, Watermark delay 5 s, Allowed lateness 300 s and State per key 32 KB, with the default Memory.
