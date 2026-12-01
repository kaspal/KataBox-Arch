## 1
When the sale opens, far more people press Buy in one second than the database can check out in one second. No design makes the database faster than that. What should happen to everyone it can't serve right now?

## 2
Don't let the crowd reach the database at all. Put every buyer in a line and tell them so at once; then let workers take buyers from the front of the line, no more at a time than the database can run. Too few workers and the line never empties; too many and the database refuses checkouts again. Make the line deep enough to hold everyone who arrives in the rush.

## 3
Put an AWS ALB in front of 2 Go App Servers that publish each buyer to a RabbitMQ Queue with a max depth of 500,000. Consume it with Celery Admission Workers: 3 instances, concurrency 32 (96 checkouts at once, under the database's 100), service time 5 ms. They write each checkout to PostgreSQL.
