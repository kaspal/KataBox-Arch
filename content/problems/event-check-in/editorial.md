# Editorial

## Where the load goes

At 4,000 requests a second, 2,000 are checks and 2,000 are admits. Without a cache, every check is a database read and every admit is a read and a write: 6,000 database calls a second for one PostgreSQL card. When the stadium opens its doors, the traffic goes up 3 times for 30 seconds: 12,000 requests and 18,000 database calls a second.

The checks look like a job for a cache, but not the usual one. Each of the 3 million tickets is scanned about once, so a cache that fills on a miss and forgets after a few minutes never sees the same ticket twice. The list of valid tickets is known before the doors open; the cache has to hold all of it, all night.

The admits are the other half. 5% of them, 100 a second, land on 200 copied barcodes. Between the admit's read and its write there is an App Server round trip, and two copies at two turnstiles fit in that gap.

## The reference design

An AWS ALB sends the scanners to 4 Go App Servers. Checks go through a Redis Cache, the Valid Tickets Cache, with 4 GB of memory and a TTL of 43,200 s, to the PostgreSQL Tickets DB. Admits go to PostgreSQL, with "Conditional writes (check and set in one step)" on. This costs about $614 per month: $280 for the App Servers, $260 for PostgreSQL, $49 for Redis and $25 for the ALB.

Each changed prop has a reason:
- **The TTL is the length of the night.** 43,200 s is 12 hours, so a ticket loaded before the doors open is still there when its fan arrives. With the default 300 s, the cache forgets tickets before they are scanned: "The stadium opens its doors" then fails with about 6.2% errors and a p95 of about 230 ms, almost as if there were no cache.
- **The memory holds every ticket.** 3 million records of 1 KB are 3 GB; 4 GB holds them all with room to spare. The default 2 GB holds two thirds of them, and the rest always go to the database.
- **The admit is one atomic step.** With conditional writes, the admit is `UPDATE tickets SET used_at = now() WHERE id = ? AND used_at IS NULL`. The database checks and marks in the same step, so when two copies race, one fan gets in and the other scanner shows "already used".

On "A busy Saturday night" the p95 is about 35.1 ms, with no errors; over the run the App Servers are about 23% busy and PostgreSQL about 27%. On "The stadium opens its doors" the p95 stays at about 35.1 ms, with no errors and no conflicts; the run averages are about 46% and 54%.

The cache can be a moment behind: a check of a ticket admitted a moment ago may still say "not used" (about 0.1% of reads in the doors-open test). That is fine. The check only lights the scanner; the conditional admit decides who gets in.

For the cost challenge, a proof design comes in at 73% of the reference's cost, under the 75% target. It keeps the same shape, the long TTL and the conditional writes, with 3 App Servers, a 2 GB cache and Aurora PostgreSQL in place of PostgreSQL.

## Why the first try breaks

A common first try is the same ALB and 4 App Servers in front of one PostgreSQL card, with no cache and no conditional writes. It costs about $565 per month and passes "A busy Saturday night" with a p95 of about 35.8 ms. It already lets copies in: about 37 conflicts happen in that run, but that test doesn't judge them.

"The stadium opens its doors" breaks it in two ways. Every check goes to the database, PostgreSQL slows down under 18,000 calls a second, and the App Servers fill up waiting for it: about 10% of the requests fail, with a p95 of about 240 ms. Meanwhile the admits race on the copied barcodes: about 267 conflicts, each one a second fan through the gate on the same ticket. The test allows none.

The point is this: a cache helps only if the data is in it when it is asked for. Here the data is known in advance and read once, so load all of it and keep it all night. And a limit like "one entry per ticket" is enforced by a conditional write, not by reading first and writing after.

## What the simulator leaves out

Loading the ticket list before the doors open is not simulated: the cache starts warm, as if it had been loaded. Tickets sold at the box office tonight, and tickets cancelled, would also have to reach the cache. Real scanners keep working offline with a local copy of the list and sync their admits later, which brings its own duplicates to reconcile. A single Redis node and a single database are single points of failure here; no test kills them.

## Things to try

- Turn off "Conditional writes (check and set in one step)" in the reference and run "The stadium opens its doors". Count the conflicts.
- Set the cache's TTL back to 300 s and run the doors-open test. Watch PostgreSQL's load come back.
- Lower the cache to 2 GB and compare PostgreSQL's load with 4 GB.
