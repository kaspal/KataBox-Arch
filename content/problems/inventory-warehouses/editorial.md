# Editorial

## Where the load goes

At 3,000 requests a second, 2,700 are page views and 300 are orders. The page views are very uneven: with a Zipf popularity of 1.2 over 1 million records, the hottest record alone gets about 19% of them, around 500 reads a second on a normal day. A NoSQL table keeps each record on one partition, so all of those reads go to the same partition, however many partitions the table has. A DynamoDB partition serves about 3,000 reads a second, and a write costs it as much as 3 reads.

"A sneaker drop" multiplies the traffic by 5 for 30 seconds. The hottest record would then take about 2,500 reads a second on its own, close to a whole partition, before counting the other records that share it. Orders go up 5 times too, to 1,500 a second, and every one of them is a read and a write that no cache can take.

The orders race as well. 20% of them are for one hot product, stocked at 5 warehouses: on a normal day that is 60 orders a second, 12 for each stock record. In "The last units of a hot item" orders double, and 24 orders a second hit each of those records. A read and a write take a few milliseconds, so two orders often read the same count before either writes.

So there are three separate problems: one hot record's reads, the volume of writes during a launch, and orders racing for the same count.

## The reference design

An AWS ALB sends shoppers to 4 Go App Servers. Page views go cache-aside through a Redis Cache with a TTL of 5 s, in front of a DynamoDB table with 16 partitions and "Conditional writes (check and set in one step)" on. Orders read and write the table directly. This costs about $1,106 per month: $776 for DynamoDB, $280 for the App Servers, $25 for the ALB and $24 for Redis.

Each piece answers one of the problems:
- **The cache takes the hot reads.** A hot product's page is answered from Redis, and its record is read from the table about once every 5 seconds instead of thousands of times a second. The TTL is cut from the default 300 s to 5 s because a stock count changes with every order: a 5-minute-old "3 left" could be very wrong, while a 5-second-old one is a fair hint. Even so, about 47.5% of stock reads are older than the last order on a normal day. That is accepted: the page is a hint, and the order is what decides.
- **The partitions take the writes.** Orders can't be cached. 16 partitions instead of the default 4 spread the launch's 1,500 orders a second over more partitions. On on-demand DynamoDB, partitions cost nothing extra here; you pay per request.
- **The conditional write stops the oversell.** The order writes "one unit less, only if the count is still what I read" (a DynamoDB condition expression). When two orders race, one write succeeds and the other is refused cleanly: that customer is told the item just sold out at that warehouse, and the shop can offer the next one.

On "A normal day" the p95 is about 26.6 ms, with no errors, and the table is about 5% busy. In "A sneaker drop" the p95 stays at about 26.6 ms, with about 0.006% errors. In "The last units of a hot item" the p95 is about 29.9 ms, with no oversells.

Tuning showed that each piece is needed:
- The cache and the conditional writes with the default 4 partitions fail the drop: about 1.11% errors, because the launch's orders fill the partitions.
- Conditional writes and 32 partitions with no cache fail the drop too: about 6.2% errors. More partitions spread many records, but the hottest record still has one partition, and it is full.

A different store changes the numbers. A self-managed Cassandra cluster of 4 nodes, with conditional writes and no cache, passes every test for about $1,305 a month: each Cassandra partition here is a whole node, with far more room than a DynamoDB partition, so one hot record fits. It is the same lesson at a larger size: a hot record still lives in one place, and a bigger launch would fill it.

## Why the first try breaks

A common first try is the same App Servers on a DynamoDB table with the defaults: 4 partitions, no conditional writes and no cache. Orders read the count, then write it. It costs about $1,786 per month, most of it for the reads that a cache would have absorbed, and it passes "A normal day" with a p95 of about 27.7 ms. The table is already about 44% busy.

"A sneaker drop" breaks it at once. From the first second of the spike, about 53% of the requests fail every second, and about 44.4% fail over the whole run. The partition holding the hot record can't keep up, and the others are full of the launch's orders.

"The last units of a hot item" breaks it a second way. Its errors are low, about 0.1%, but 2,311 units are sold twice in one minute: pairs of orders that both read the same count and both wrote "one less". The test allows none.

The point is this: more partitions spread many keys but never split one hot key, so hot reads that can be a little old belong in a cache. And a count that must be exact is changed with a conditional write, never with a read and a separate write.

## What the simulator leaves out

Real DynamoDB splits a hot partition over time and adds burst capacity, and DAX is the managed cache usually put in front of it; here partitions are fixed and Redis plays the cache. An order here takes one unit from one warehouse: falling back to the next warehouse when one is sold out, holding stock while a payment runs, and putting stock back for returns are not simulated. Conditional writes in Cassandra (lightweight transactions) cost several round trips in real life; here they cost the same as a normal write.

## Things to try

- Turn off the conditional writes in the reference and run "The last units of a hot item". Count the oversells.
- Remove the Redis Cache from the reference and raise the partitions to 32. Run "A sneaker drop" and compare its errors with the reference's.
- Set the cache's TTL to 60 s and run "A normal day". Compare how many stock reads are out of date with a TTL of 5 s.
