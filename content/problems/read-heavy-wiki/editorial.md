# Editorial

## Where the load goes
At 4,000 requests a second, about 3,430 are anonymous reads, 560 are signed-in reads and 8 are edits. Every read without a cache is an App Server slot plus a 48 KB database read, and a read that size takes the database about 1.75 times as long as a small one.

The reads are skewed, and news makes them far more so. In "A famous person dies" traffic goes up 6 times for 30 seconds, to 24,000 requests a second, and the popularity sharpens to a Zipf of 1.3: one article takes a large share of every read. It is the same text, sent again and again.

The edits are few, but they land on the articles people are reading. In "Editors rush to update the story" edits go up 10 times, to 80 a second, signed-in reads double, and most of both hit the famous article. That is the test of whether readers see the new text.

## The reference design
The readers are wired to a CloudFront CDN alone, which forwards misses and signed-in pages to an AWS ALB and 2 Node.js App Servers. The App Servers read through a Redis Cache (cache-aside) in front of PostgreSQL. An edit is written to PostgreSQL's primary, then written into Redis (write-through). Every card is at its defaults: the CDN keeps a page for 3,600 s, and Redis has 2 GB, room for about 43,000 articles of 48 KB, which covers the famous ones.

On "A normal evening" it costs about $11,017 per month: $10,567 for the CDN, $260 for PostgreSQL, $140 for the App Servers, $25 for the ALB and $24 for Redis. The p95 is about 28.2 ms, the App Servers are about 9% busy and the database about 3%. Each layer takes its share:
- **The CDN answers the anonymous reads.** Their pages are the same for everyone, so the edge answers nearly all of them. They never take an App Server slot.
- **Redis answers the signed-in reads.** Their pages differ, but the article text doesn't. The App Server builds the page around text from Redis, and only the rare article that isn't in memory reaches the database.
- **Write-through keeps Redis fresh.** Cache-aside alone never notices an edit: Redis would keep handing out the text it read before the change until the entry expires. Writing the new text into Redis right after the database means the next reader gets it.

"A famous person dies" runs with a p95 of about 23.2 ms and no errors; the App Servers rise to about 25% busy. "Editors rush to update the story" has a p95 of about 28.8 ms and about 0.75% stale reads. Those few come from the moment between the database commit and the Redis write, a millisecond or two in which a signed-in reader can still get the old text. With 80 edits a second, most of them on one article, that window is open often enough to count, and it stays well under the 2% limit.

The CDN is most of the bill, because it charges for every request it answers. That is the trade: you pay per read at the edge, and in return a crowd reading one article costs your servers almost nothing. For the cost challenge, there is a design at about 8% of the reference's cost ($869): no CDN at all, the ALB in front of 8 Node.js App Servers, with the same Redis and PostgreSQL. Redis already holds the famous article, so the App Servers only pass its text along, and 8 of them carry the 24,000 requests a second at about 38% busy. The target is 50% of the reference's cost. It passes here because the simulator bills neither the bandwidth your servers send to readers nor the distance to readers far from your region; a real wiki pays for both, and that is where a CDN earns its price (see below).

## Why the first try breaks
A common first try is an AWS ALB in front of 3 Node.js App Servers, each reading every article from PostgreSQL. It costs about $495 per month and passes "A normal evening" with a p95 of about 49.1 ms, but the App Servers are already about 51% busy and the database about 44%.

"A famous person dies" breaks it. Six times the reads means six times the database reads, and six times the App Server slots held while they wait. The App Servers fill up and drop requests, and about 57.4% of the requests fail, with a p95 of about 240 ms. Almost all of those reads asked for the same article: the database read it again for each of them.

A second try is to keep every read on the database but spread the reads over read replicas. With 8 App Servers and PostgreSQL plus 3 replicas, it costs about $1,625 per month. It still fails "A famous person dies" with about 10.3% errors, and on "Editors rush to update the story" about 17.6% of reads are stale. A replica copies the primary about 50 ms late, and the famous article is edited so often that a replica is nearly always behind on it.

The point: when most reads are the same, answer them from a copy, as far out as the copy can go. Shared pages go to the edge; shared text goes to memory. Then make sure an edit replaces the copy, instead of waiting for it to expire.

## What the simulator leaves out
The CDN's purge on every edit is not simulated, and CDN copies are never counted as stale; a real purge takes a moment to reach every edge location. The CDN is one shared cache with unlimited room, and bandwidth is not billed, neither the CDN's nor your servers'. At 48 KB a read, 4,000 reads a second is about 500 TB a month, which a real origin pays for at internet egress prices; that is why the challenge design without a CDN comes out so cheap here. A real wiki also caches the parsed HTML (not just the text), keeps a history of every revision, and handles edit conflicts; none of that is modelled here.

## Things to try
- Replace Redis with two PostgreSQL read replicas and run "Editors rush to update the story". Watch the stale reads.
- Remove the CDN, wire the readers to the ALB, and add App Servers until "A famous person dies" passes. Compare the bill.
- Halve Redis to 1 GB and watch the database's load on "A normal evening".
