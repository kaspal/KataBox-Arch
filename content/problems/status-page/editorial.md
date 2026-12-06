# Editorial

## Where the load goes

On a quiet day the page gets about 400 requests a second: 396 views and 4 monitor reports. That is small. The hard part is the timing: the page matters only while the product is broken, and that is exactly when traffic jumps 20 times, to about 8,000 requests a second.

So two things decide the design. First, the page must not depend on anything the product depends on, or it goes down with it. Second, the flood of views must not reach a server at all. There are only 200 pages, and a few of them get most of the views, so an edge cache answers almost every request. With a TTL of 30 s, the origin sees at most 200 / 30 ≈ 7 misses a second, however many people are watching.

## The reference design

The Client talks only to a CloudFront CDN with a TTL of 30 s. Behind it, an NGINX Load Balancer sends misses and monitor reports to one Go App Server, the status service. It reads the pages from S3 Object Storage and writes the monitors' results there. Nothing in the design is shared with the product: no PostgreSQL, no product App Servers.

It costs about $1,304 per month: $1,149 for the CDN, $60 for S3, $70 for the App Server and $25 for the Load Balancer. A quiet day has a p95 of about 7.9 ms.

"Word of a slowdown spreads" multiplies the traffic by 20 for 30 seconds. The CDN absorbs it: the p95 is about 7.1 ms, there are no errors, and the App Server is about 5% busy at most.

"The product's database goes down" kills every SQL database 20 seconds in, for good, and multiplies the traffic by 20 from the same moment. The status page has no SQL database, so nothing changes for it: no errors, a p95 of about 7.1 ms, and the App Server is about 6% busy. The monitors keep reporting, so the page shows the outage as it happens.

Two props differ from their defaults:
- **CDN TTL 30 s** (default 3,600 s). During an incident, a page an hour old is useless. 30 s keeps the page close to live and still answers almost every view at the edge.
- **App Server instances 1** (default 2). The status service sees about 11 requests a second (misses and reports); one instance is about 1% busy.

## Why the first try breaks

The obvious first try adds the status page to the product: the Client goes through the product's Load Balancer to its two Go App Servers, which read the status from the product's PostgreSQL and write the monitors' results there. It costs about $425 per month, and it passes both visible tests: a p95 of about 29.4 ms on a quiet day and about 28.8 ms during the spike, with the App Servers about 45% busy.

Then the product's database dies, and the status page dies with it: about 97.5% of requests fail. Every view and every report needs PostgreSQL. The page goes dark at the one moment people need it, and it can't even record that the product is down.

A CDN in front of the same design doesn't save it. It still fails the hidden test, with about 1.0% errors: the views it has cached survive, but every miss and every monitor report still goes to the dead database.

The point is this: a status page is a separate system, on separate infrastructure. If it shares a database, a server or a deploy with the product, it shares the product's outages.

## What the simulator leaves out

A real status page is often hosted by another company, or at least in another cloud account and Region, so that it survives the product's provider having a bad day; here the only failure is the product's database. Staff posting incident notes, email and SMS subscriptions, and CDN invalidation when the status changes are not simulated. The CDN's TTL decides freshness. The simulator counts a view served from a copy older than the latest monitor report as stale, but this problem doesn't grade stale views.

## Things to try

- Wire the Client to both the CDN and the Load Balancer, and watch how much of the spike reaches the App Server.
- Set the CDN's TTL to 3,600 s. The cost hardly moves; think about what a visitor sees an hour into an incident.
- Remove the CDN and put a Redis Cache in the status service instead. How many App Servers does the spike need, and what does that cost?
