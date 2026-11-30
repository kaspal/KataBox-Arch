## 1

Multiply the series by ten and divide by the nodes. How many Time-Series Database nodes would it take to stay under twice the limit, and what would they cost against the budget?

## 2

You can't afford a database big enough for a mistake that lasts 20 seconds. What you can do is make sure nothing is lost while it lasts. A refused write that the agent was waiting for is a dropped batch. A refused write taken from a stream is retried later, and the record stays in the stream until it lands.

## 3

Behind an NGINX Load Balancer, have a Go App Server gateway (2 instances) publish every push to an Apache Kafka Stream with 96 partitions. Four Celery Workers (concurrency 16, service time 5 ms) consume it and write to a Grafana Mimir Time-Series Database with 2 instances. The gateway also serves the dashboard reads from the database.
