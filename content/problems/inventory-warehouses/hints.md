## 1

Two different things go wrong with a hot product. Its page is read thousands of times a second, and all of those reads are for one record that lives on one partition. And its orders race each other for the same few counts. Which of these can more partitions fix, and which can't they?

## 2

More partitions spread many different records, but one hot record still lands on one partition. Reads that can be a few seconds old don't have to reach the table at all: answer them from a cache. Writes can't be cached, so give the table enough partitions for the orders during a launch. For the race, a write that only succeeds if the count is still what you read (or still above zero) lets only one order take the last unit.

## 3

Put an AWS ALB in front of 4 Go App Servers. Read stock through a Redis Cache with a TTL of 5 s. Use DynamoDB with 16 partitions and "Conditional writes (check and set in one step)" on.
