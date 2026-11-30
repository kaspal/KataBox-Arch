## 1

A search for a word in the middle of a description can't use an ordinary database index. How many of those 200 ms searches can 100 database connections finish in a second, and how many arrive on a busy Monday?

## 2

Search where the words are already indexed: write each crawled table into a Search Index, and run the searches there, at about 20 ms each. Then size the crawlers: a crawl holds a connector slot for about 0.3 s (the source's API plus the write), so 25 crawls a second keep about 8 slots busy, and five times the crawls about 40.

## 3

Put an AWS ALB in front of 2 Go App Servers that search an Elasticsearch Search Index at its defaults. An Airflow Scheduler publishes the tables to crawl to a RabbitMQ Queue, consumed by Kafka Connect with 2 instances and a concurrency of 32 (64 slots), which writes into the same Elasticsearch.
