# Editorial

## Where the load goes

Almost all of the traffic is writes: 9,600 position updates a second against 400 reads. Each write is tiny, a few hundred bytes, and each one replaces the last value for its order. Nobody reads an old position, and the history is kept elsewhere. So the store needs to take many small overwrites quickly. It doesn't need durable rows, indexes or transactions.

The other half is delivery. 40,000 customers each watch one courier, and each receives a new position every 4 seconds: 40,000 ÷ 4 = 10,000 pushes a second. Every update goes to exactly one connection. That is easy for the gateways: two Socket.IO instances hold up to 200,000 connections and push 100,000 messages a second with their default settings.

The hidden test multiplies everything by 2.5 for 30 seconds: 24,000 writes and 25,000 pushes a second.

## The reference design

The Client goes through an AWS ALB. Position updates and screen opens reach 4 Go App Servers, which write each position into a Redis Cache used as a store, and read it back from there. The customers' WebSocket connections go through the same ALB to one Socket.IO WebSocket Gateway card with its default 2 instances. There is no SQL database.

It costs about $451 per month: $280 for the App Servers, $140 for the gateway, $25 for the ALB and $6 for Redis. "A weekday dinner" has a p95 of about 15.3 ms, with the App Servers about 28% busy and Redis about 11%. Every customer stays connected.

"Rain on a Friday night" passes with no errors and the same p95 of about 15.3 ms. The App Servers reach about 49% busy and Redis about 19%. A write into memory takes about 0.01 ms, so a write hardly holds the App Server's slot longer than the App Server's own work.

Two props differ from their defaults:
- **App Server instances 4** (default 2). With 2, the rush fills every slot: about 20.5% of requests fail.
- **Redis memory 0.5 GB** (default 2 GB). 40,000 positions of 0.2 KB are about 8 MB, so the default would be paying for memory nobody uses.

For the cost challenge, a proof design comes in at 69% of the reference's cost, under the 70% target. It keeps the same shape with less headroom: 3 App Servers and a single gateway instance.

## Why the first try breaks

The obvious first try stores the positions where the orders live: the same edge and gateway, 4 Go App Servers, and PostgreSQL for both the writes and the reads. It costs about $705 and passes "A weekday dinner" with a p95 of about 24.6 ms, but PostgreSQL is already about 64% busy and the App Servers about 53%.

"Rain on a Friday night" fails with about 26.5% errors and a p95 of about 155 ms. PostgreSQL reaches about 82% busy and its queue grows. Each App Server keeps its slot until its write answers, so the slow writes tie up the App Server tier, which runs out of slots and drops requests.

Splitting PostgreSQL into 2 shards doesn't fix it. It costs about $965, over the budget, and still fails the rush with about 17.3% errors: the database is only 46% busy, but each write still holds an App Server slot for milliseconds instead of microseconds.

The point is this: a stream of small overwrites where only the latest value matters belongs in memory, not in a database built to keep every row. And when each update has one reader, push it down that reader's connection instead of having the reader ask again and again.

## What the simulator leaves out

Redis here is a store with no persistence: if it dies, the positions are gone until each courier's next update a few seconds later, which is acceptable for this data but would not be for orders. That failure is not tested. The pushes are modelled as a rate per connection; the simulator does not route each update to its customer's own gateway, which in a real system needs a pub/sub channel or a lookup of who holds which connection. Mobile networks dropping connections, GPS batching and the trip history are not simulated.

## Things to try

- Set the App Servers to 2 instances and run the hidden test. Which card gives way first?
- Replace Redis with PostgreSQL and add App Servers until the rush passes. Compare the cost with the reference.
- Remove the WebSocket gateway's second instance. Do 40,000 connections still fit, and how much room is left for pushes?
