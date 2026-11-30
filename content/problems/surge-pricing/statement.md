# Surge Pricing

## The product

You run pricing for a ride-hailing app in one large city, split into 3,000 small areas. Each area has a surge multiplier: when many riders ask for rides and few drivers are free, the price goes up, which brings drivers in and spreads the demand out. The multiplier comes from the last minute of demand in the area, and a price up to about 10 seconds old is fine.

Every rider who opens the app sees the price for their area before they book, so price checks are most of the traffic, and they cluster: downtown, the airport and the stadium get far more of them than the suburbs. When a concert ends, tens of thousands of people check the price in the same few areas within minutes.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 2,500 requests/s |
| p95 latency | 200 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost events | none |
| Late events | 1% or less of the windowed events |
| Budget | $750 per month |

## The traffic

- **Show a rider the price for their area** (96%). The request may pass a load balancer and reaches your App Servers, which read the area's price from a cache used as a store, or compute it from the SQL Database. Computing it means counting the area's ride requests and free drivers over the last minute: in SQL that query reads about 192 KB of recent rows, and the simulator's SQL time grows with the data a query reads, so it takes about 20 ms at the median instead of 5 ms. The 3,000 areas follow a Zipf popularity of 1.1.
- **A rider asks for a ride, or a driver comes free** (3.5%). The App Server publishes the event to a stream. A consumer (a worker, or a Stream Processor) takes it from the stream and writes to the cache or to the SQL Database. Its latency is measured to that write (completion). These events reach the stream about 0.3 s after they happen at the median, 3 s at p99.
- **The same, from a phone on a weak signal** (0.5%). The same event, but the phone holds it until it gets through: about 8 s late at the median, 60 s at p99.

A Stream Processor can count in windows. A **sliding** window of 60 s with a 10 s slide gives a fresh one-minute count every 10 seconds; a **tumbling** window gives one count per window. A window's results leave when the window ends plus the **watermark delay**. An event that arrives after its window has closed still updates it within the **allowed lateness**; beyond that it is late, and it is left out of the count. In a sliding window each record costs (window ÷ slide) times the work. When a window closes, all its results are written at once.

There are no outside services in this problem.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal Friday evening**: the traffic above, at peak.
- **The stadium's cell network is overloaded**: ten times the events from phones on a weak signal. In this test the p95 may reach 30 s, since more of the traffic is events measured to their window's result.

One more test is hidden, and you see only its name: **A concert ends: three times the price checks**. Your design has to pass all three.
