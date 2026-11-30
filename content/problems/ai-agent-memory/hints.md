## 1

Three kinds of memory, three ways to read them. Which of them needs a search by meaning, and which only a lookup by id? Then count the searches: at the peak, how many recalls run at once, and how many can one shard run?

## 2

Searches in flight = searches a second × time per search. On a normal day 350 recalls a second at about 30 ms each (a little more on average) keep one shard about 80% busy. A routine runs several planning steps, each with a recall, so at 9:00 recalls multiply. Splitting the memories over more shards barely shortens a search; what it adds is 16 more searches at a time per shard.

## 3

An AWS ALB in front of 2 Go App Servers. A Qdrant Vector Database with "Vectors (millions)" 800 and 4 shards for recall. A DynamoDB NoSQL Store with its defaults for episodes, and a Redis Cache (2 GB) in front of it, which the App Server also writes when it saves a turn.
