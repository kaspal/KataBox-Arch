# Editorial

## Where the load goes

At 500 rps, almost every request is a refresh, and each one the Results service answers costs it about 80 ms. That is about 40 App Server slots busy all evening: fine for 2 instances with 128 slots. When the polls close the traffic jumps to 40 times the peak, 20,000 rps, for a full minute. Built one by one, that is about 1,600 slots: 25 instances with no margin at all.

But most of those refreshes ask for the same pages. The national page and the big states get most of them, and each changes a few times a second at most. Building the national page hundreds of times a second, when every copy may be up to 5 seconds old, is wasted work. A copy of the finished page, kept at the edge for 5 seconds, means the service builds each page at most once every 5 seconds, however many people refresh it.

## The reference design

A CloudFront CDN with a TTL of 5 s and "Coalesce misses (stampede guard)" on sits in front of an AWS ALB and the Results service: 2 Go instances with a Service time of 80 ms, the time the statement gives for building a page. The service reads the counts from PostgreSQL. County reports go the other way: the service publishes them to a RabbitMQ queue, and 2 Celery Count loaders (Service time 10 ms: writing a few counts is small work) write them to the database. This costs about $2,049 per month: $1,414 for the CDN, $260 for PostgreSQL, $140 each for the Results service and the loaders, $70 for the queue and $25 for the ALB.

On "The evening before the polls close" the p95 is about 164 ms, mostly the 80 ms page builds and their slow tail, with no errors and no stale reads. The Results service is about 13% busy: the CDN answers most refreshes.

"The polls close" runs for 100 seconds and multiplies the traffic by 40 from 20 seconds in, for 60 seconds. The CDN takes the storm. The service still builds each page at most once per TTL, because the stampede guard makes the refreshes that miss the same page wait for one build, so its load grows far less than the traffic: it is about 47% busy over the test. A few refreshes fail in the first second of the spike, while pages nobody had asked for in the last 5 seconds are built for the first time: about 0.020% errors in all. The p95 falls to about 70 ms, because almost every refresh is now a CDN hit. No read is stale: every page is built from the primary's current counts, and no copy is kept longer than the 5 seconds the rule allows.

The TTL is a trade-off with a hard ceiling. The statement allows 5 seconds, and 5 is what the reference uses: the longest copy the rule allows is the one that saves the most builds. With a TTL of 1 s, the same 2 instances build far more often (about 20% busy on the quiet evening instead of 13%), and about 6% of the requests in the storm test fail. A longer TTL would be even cheaper on the origin, but the networks would be quoting numbers up to a minute old, and the simulator counts those copies as stale reads.

The county reports go through a queue so that a burst of reports when the polls close waits a moment instead of competing with the page builds for the service's slots. It isn't what makes the storm survivable, and a design without it can pass.

This problem has no cost challenge. The CDN is about 69% of the bill, and it bills every refresh.

## Why the first try breaks

A common first try is an AWS ALB in front of the same 2 Go instances, reading and writing PostgreSQL directly. It costs about $425 per month and passes "The evening before the polls close": the p95 is about 226 ms, and the service is about 40% busy, because it builds every page that is asked for.

When the polls close it collapses. 20,000 refreshes a second need about 1,600 slots, and it has 128. The service's queues overflow and about 92% of the requests in the test fail.

Two fixes look tempting and fail in other ways:
- **More App Servers.** Every refresh still costs a build, so the storm needs about 1,600 slots: 32 Go instances, about $2,240 a month on their own, for a tier that sits idle every other night. With an ALB, a cache and the database, such a design costs about $2,549, over the budget.
- **A cache in front of the database.** It doesn't remove the 80 ms build, so it needs those 32 instances anyway. And its copies are older than the latest counts: with 32 instances and a Redis Cache at its default TTL of 300 s, about 41% of reads are stale on the quiet evening and about 80% when the polls close. Even with a TTL of 5 s it is about 15% and 54%: the busiest pages change faster than that.

The point is this: in a refresh storm, the load is many copies of the same few answers. Cache the finished answer at the edge, for as long as the product allows, and the origin's work stops growing with the audience.

## What the simulator leaves out

The simulator counts a CDN's copy as a stale read when it misses counts written more than 5 seconds earlier, the statement's rule, so it checks the reference's TTL. Real CDNs usually collapse simultaneous misses for the same page into one request to the origin; in the simulator a CDN does that only with its stampede guard on, as in the reference.

Real results sites also use `stale-while-revalidate`, so a page past its TTL is served once more while the CDN fetches a new one, and they precompute the busiest pages whenever counts change instead of on demand. Neither is simulated here.

## Things to try

- Set the CDN's TTL to 1 s and run "The polls close". Watch the Results service's busy share and the errors.
- Remove the CDN from the reference and add a Redis Cache in front of PostgreSQL. Check the stale reads, then count the instances the storm needs.
- Set the CDN's TTL to 60 s. The service barely works. Check the stale reads: why is that the wrong answer?
