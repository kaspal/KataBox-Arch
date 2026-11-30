## 1

Every price check that computes the multiplier holds a database connection for about 20 ms. How many connections are busy at 2,400 checks a second, and at three times that? Now count how many different answers there really are: 3,000 areas, each changing at most every few seconds.

## 2

Compute each area's multiplier once, where the events arrive, not once per rider. A Stream Processor with a sliding window counts the last minute of demand per area and writes the result every slide; the App Servers just read it from a cache. Then size the window's allowed lateness for the phones that send their events up to a minute late.

## 3

Behind an AWS ALB, 2 Go App Servers read prices from a Dragonfly Cache and publish events to an Apache Kafka Stream. An Apache Flink Stream Processor consumes the stream with a sliding window (60 s, slide 10 s, watermark 5 s) and an allowed lateness of 60 s, and writes the results to the Dragonfly Cache.
