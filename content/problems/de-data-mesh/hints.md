## 1

On one shared warehouse, every domain's dashboards live and die together. If it is down for 30 s of a 120 s test, what share of all requests fails? And when one 10 GB analysis lands on it, how long does every small query behind it wait?

## 2

Give each domain its own platform: its service publishes to its own Stream, its own connector loads its own warehouse, and its dashboards query only that warehouse. Then an outage takes down one domain's dashboards (about a quarter of the requests, for 30 s: about 6% of the test), and Marketing's month-end scans wait only behind each other. A spare shared warehouse also survives the outage, but at month-end the analyses land on every warehouse in the pool.

## 3

For each domain, wire its service to an Apache Kafka Stream (default 6 partitions), consumed by Kafka Connect with a concurrency of 8, which loads a Snowflake warehouse with 1 instance; the service queries the same warehouse. Orders uses 2 Go App Servers, Marketing 2 Generic Microservices, Logistics AWS Lambda, all behind one AWS ALB. Set the clients' Timeout to 60,000 ms.
