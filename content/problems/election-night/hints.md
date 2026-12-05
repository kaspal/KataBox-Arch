## 1

When the polls close, how many times a second does the Results service build the national page? Does it need to build it that often, if every copy may be up to 5 seconds old?

## 2

80 ms of App Server time per refresh is cheap at 500 refreshes a second and very expensive at 40 times that. A copy of the finished page, kept for a few seconds close to the readers, turns thousands of refreshes of one page into one build every few seconds. A cache in front of the database doesn't help here: the Results service still builds every page, and the copy it reads is older than the latest counts.

## 3

Put a CloudFront CDN with a TTL of 5 s and "Coalesce misses (stampede guard)" on in front of an AWS ALB and the Results service (2 Go instances, Service time 80 ms), which reads a PostgreSQL database. Have the service publish county reports to a RabbitMQ queue, with 2 Celery Workers (Service time 10 ms) writing them to the database.
