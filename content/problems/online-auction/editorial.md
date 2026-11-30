# Editorial

## Where the load goes

At 3,000 requests a second, 1,800 are page views and 1,200 are bids. Each bid is a read and a write on the database. 20% of the bids, 240 a second, land on 50 auctions in their last seconds: about 5 a second on each one. Between a bid's read and its write there is an App Server round trip, and at that rate two bids on the same auction often fall into the same gap.

The pushes are the biggest flow. 300,000 watchers each get a new top bid every 5 seconds on average: 60,000 messages a second. A Socket.IO instance holds up to 100,000 connections and sends 50,000 messages a second, so on a normal evening 4 instances do both jobs with room to spare.

"The last seconds of the big auctions" multiplies everything by 5 for 20 seconds, from 20 seconds in: 15,000 requests, 6,000 bids and 300,000 pushes a second. The connections don't change; the messages they carry do.

## The reference design

An AWS ALB sends the page views and bids to 6 Go App Servers, and the WebSocket connections to the Bid Push Gateway, 9 Socket.IO instances. Page views go cache-aside through a Redis Cache, at its defaults, to the PostgreSQL Auctions DB. Bids go to PostgreSQL, with "Conditional writes (check and set in one step)" on. This costs about $1,359 per month: $630 for the push gateway, $420 for the App Servers, $260 for PostgreSQL, $25 for the ALB and $24 for Redis.

Each choice answers one part of the close:
- **The bid is one atomic step.** With conditional writes, a bid is `UPDATE auctions SET top_bid = ?, leader = ? WHERE id = ? AND top_bid < ?`. The database compares and writes in the same step, so when two bids race, the higher one is stored and the other bidder is told at once that they have been outbid.
- **The gateways are sized for the burst.** 9 instances send 450,000 messages a second, so the 300,000 a second at the close keep them about two-thirds busy. Holding 300,000 connections would take only 3.
- **The cache takes the page views.** Without it, the extra views at the close go to PostgreSQL with the bids, and the App Servers fill up waiting: the reference without its cache fails the closing test with about 18% errors.

On "A busy evening" the p95 is about 1 ms, with no errors: almost everything measured is a push, and pushes leave as soon as they arrive. Over the run the App Servers are about 11% busy and PostgreSQL about 18%. On "The last seconds of the big auctions" the p95 stays at about 1 ms, with no errors and no conflicts; the run averages are about 25% and 41%.

A page view may show a top bid that is already old: about 21% of the reads in "A busy evening" come from a cached copy older than the auction's last bid. That is fine. The page is a starting point; the push brings the live price, and the conditional write decides who leads.

For the cost challenge, a proof design comes in at 68% of the reference's cost, under the 70% target. It keeps the conditional writes and the cache, with 4 App Servers, Aurora PostgreSQL in place of PostgreSQL, a 0.5 GB Redis and 6 push gateway instances: exactly the 300,000 messages a second of the close, with nothing to spare.

## Why the first try breaks

A common first try has the same ALB, App Servers, cache and PostgreSQL, with no conditional writes, and a push gateway of 4 Socket.IO instances: enough for the connections and for a normal evening's pushes. It costs about $1,009 per month and passes "A busy evening" with a p95 of about 1 ms. It already races: about 942 conflicts happen in that run, but that test doesn't judge them.

"The last seconds of the big auctions" breaks it twice. The bids race on the closing auctions: about 7,458 conflicts, each one two bidders told they lead, or a higher bid lost under a lower one. And 4 instances send 200,000 messages a second while 300,000 arrive: the new top bids queue at the gateways for the whole burst and drain only some 13 seconds after it ends. The p95 reaches about 9.3 s, so the watchers learn they were outbid after the auction has closed.

The point is this: the close of an auction is a race and a broadcast at the same moment. Let the database decide the race in one conditional step, and size the push gateways for the messages of the busiest second, not for the connections of an average one.

## What the simulator leaves out

The simulator pushes at a fixed rate per watcher; it doesn't tie each push to the bid that caused it, and it doesn't send each push only to the watchers of that auction. Real auction sites also extend an auction by a minute or two when a bid arrives in its last seconds, which spreads the final race out. A single PostgreSQL row lock would also make the bids on one auction queue behind each other; here that serialisation costs no extra time.

## Things to try

- Turn off "Conditional writes (check and set in one step)" in the reference and run the closing test. Count the conflicts.
- Lower the push gateway to 5 instances and run the closing test. Watch the p95.
- Remove the Redis Cache from the reference and run the closing test. Watch the App Servers.
