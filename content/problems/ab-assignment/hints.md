## 1

A user's variant has to be the same on every page view. Does that mean it has to be stored somewhere and read back 9,800 times a second? What else gives the same answer for the same user every time?

## 2

A hash of the user's id and the experiment's id always lands in the same bucket, so the App Server can work out the variant from the experiment's rules alone, in memory, with no call at all. Then no database sits in front of every page view, and its load and its outages stop mattering. The exposures are different: they must be stored, but they can wait, and the App Server shouldn't wait for a slow store.

## 3

Give the App Servers no database for assignments, and deliver the rules with a LaunchDarkly Config card beside them. 3 Go App Servers behind an AWS ALB carry the launch. Publish exposure batches to an Apache Kafka Stream with 96 partitions, and have Kafka Connect (3 instances with a concurrency of 32) write them to an Apache Iceberg Lakehouse Table.
