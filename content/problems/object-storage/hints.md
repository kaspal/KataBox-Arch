## 1

Every request touches the key index, and every write touches it twice. When one customer multiplies the writes, which card has to take every one of them?

## 2

Read replicas don't help: index writes all go to one primary. The index needs to split its writes over many machines. Hash the full object key (bucket plus name), so even one bucket's objects land on every partition. Keep headroom, because the busiest objects still pile onto whichever partition holds them.

## 3

Keep the AWS ALB, 20 Go front-end instances and two MinIO data node cards, and put the key index in Cassandra with 6 partitions.
