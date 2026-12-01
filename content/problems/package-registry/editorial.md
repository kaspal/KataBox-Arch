# Editorial

## Where the load goes

At 2,000 requests/s, about 1,000 are version lookups, about 998 are tarball downloads and about 2 are publishes. None of that is much work for the machines: a Go App Server instance has 64 slots, and a PostgreSQL member answers thousands of queries a second. The two hard parts are elsewhere.

- **Downloads.** Object storage takes about 50 ms at the median and much longer in its tail. Half of all requests are downloads, so if each one goes to object storage, the p95 is object storage's p95.
- **Freshness.** The most popular package's version list is read more than a hundred times a second. If a cached copy lives for 5 minutes, every install in those 5 minutes misses the version that was just published.

Tarballs and version lists need opposite treatment: one never changes, the other changes with every publish.

## The reference design

- **Downloads** go from the package managers to a CloudFront CDN, which fetches misses from S3. A tarball never changes, so a CDN copy is never stale, and the default TTL of an hour is fine.
- **Lookups** go through an AWS ALB Load Balancer to the Registry API, a Go App Server with the default 2 instances. It reads a Redis Cache first and, on a miss, PostgreSQL.
- **Publishes** go through the same Load Balancer to the Publish API, a second Go App Server with 2 instances. It stores the tarball in S3, writes the version to PostgreSQL, and then writes the new version list into the same Redis. That last call is a write-through: the Cache holds the new list the moment the publish is done.

This costs about $3,307 per month, of which the CDN is about $2,615, with a p95 near 22 ms.

The one prop that changed is the **Cache TTL: 3,600 seconds** (default 300). With write-through, the TTL no longer decides how fresh a list is: every publish replaces its own entry. The TTL now only decides how long an unchanged list stays cached, so a longer one keeps more packages warm. With the default 300 seconds the design also passes, with a p95 near 25 ms.

"Release day: a wave of publishes" multiplies publishes by 20, to about 40 a second, and allows at most 2% stale lookups. With write-through only about 0.03% are stale, and the p95 is about 34 ms, because publishes wait for S3 and are now 2% of the requests.

## Why the first try breaks

A common first try looks almost the same: the CDN for tarballs, the Registry API with Redis at its default TTL of 300 seconds, and the Publish API. But the Publish API writes only S3 and PostgreSQL, and leaves the Cache alone. It costs the same, about $3,307, and passes "Normal day" with a p95 near 29 ms.

On release day about 15% of lookups are stale, more than seven times the limit. A cache-aside Cache never learns of a write: a list cached just before a publish is served for up to 5 more minutes. The popular packages are both read most and published most, so their stale copies are the ones read thousands of times.

A shorter TTL narrows the window, but it doesn't close it. At 30 seconds about 8% of lookups are stale. At 5 seconds it is about 2.0%, right at the limit, and the database now refills every popular list every 5 seconds. Raising the TTL to an hour without write-through makes it worse: about 16%.

The other first try leaves out the CDN and sends downloads straight to S3. It costs only about $1,661, but its p95 on "Normal day" is about 109 ms, over the 80 ms target: half of the requests now wait for object storage.

The lesson: cache what never changes as long as you like, and when something changes, write the new value where readers look instead of waiting for the old one to expire.

## What the simulator leaves out

The simulator bills a CDN per request and doesn't bill data transfer. In a real registry, tarball traffic is measured in terabytes, and serving it straight from object storage costs far more in transfer than the CDN does. Real registries also purge the CDN copy of a version list on publish; here the version lists don't go through the CDN.

## Things to try

- Delete the edge from the Publish API to Redis and run "Release day: a wave of publishes".
- Then set the Cache TTL to 5 seconds and run it again.
- Delete the CDN, wire the package managers straight to S3, and run "Normal day".
