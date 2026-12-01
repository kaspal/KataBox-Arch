# Editorial

## Where the load goes

At 15,000 requests/s, about 14,985 are key checks and only about 15 are revocations. A PostgreSQL member works 100 queries at a time at about 5 ms each, roughly 20,000 a second, so one member carries a normal day. A launch that triples traffic for 25 seconds sends 45,000 checks a second, more than two members can answer. The 200,000 keys at 1 KB are about 200 MB, so a Cache of the default 2 GB holds all of them.

Speed is easy with a Cache. The hard part is how long a cached key may live, because a revoked key keeps working until its cached copy expires.

## The reference design

An AWS ALB Load Balancer sends every check to a Go App Server, the Key check API, with 8 instances. It reads a Redis Cache first, with the TTL set to 2 seconds; a miss reads one PostgreSQL database and fills the Cache. Revocations write to that database. This costs about $869 per month, with a p95 near 24 ms and almost no stale checks on a normal day.

The props that changed:

- **App Server instances: 8** (default 2). Each instance has 64 slots, so 8 give 512. Over the launch test they are about half busy, which leaves room for the slots held while a miss waits for the database.
- **Cache TTL: 2 seconds** (default 300). This is the lesson. Even at 2 seconds, the busy keys are read thousands of times per fill, so the database stays under a third busy on a normal day. A revoked key can be accepted for at most 2 seconds.

"A customer's launch triples traffic" triples arrivals from 20 seconds, for 25 seconds. The Cache answers most checks, the database is under half busy over the run, and the p95 is about 24 ms with no errors.

"A leak: everyone rotates their keys" multiplies revocations by 20, to about 300 a second. More checks land on a key between its revocation and the end of its cached copy's life. With a TTL of 2 seconds about 0.3% of checks are stale, a tenth of the 3% limit. At 5 seconds it is about 1%, and at 10 seconds about 1.4%. At 30 seconds it is about 4.9%, and at the default 300 seconds about 7.6%: both fail.

## Why the first try breaks

A common first try has no Cache: the same Load Balancer and 8 Go instances, reading a PostgreSQL primary and a read replica joined by a Replicate edge, so that the reads spread over both. It costs about $1,105 per month and passes "Normal day" with a p95 near 29 ms. Every check is a query, and each member is about half busy.

It passes the leak test too: with no cached copies, almost nothing is stale. The launch is where it breaks. 45,000 queries a second are more than the two members' 40,000, queries wait, the App Server slots fill while they wait, and about 22% of requests fail, with a p95 near 164 ms. A second replica would cost another $260 a month and still leave the database carrying every check.

The lesson: a Cache turns a spike in calls into a spike in Cache hits, not database queries. The price is staleness, and the TTL is how much of it you accept.

## What the simulator leaves out

Real key services often push revocations to the gateways, or delete the cached key when it is revoked, so the Cache never serves it again. The simulator's cache-aside Cache doesn't invalidate on a write: only the TTL bounds how long an old copy lives, and that is the trade-off this problem measures.

## Things to try

- Set the TTL back to 300 seconds and run "A leak: everyone rotates their keys".
- Delete the Cache and run "A customer's launch triples traffic".
- Set the TTL to 1 second and watch the database's load on a normal day.
