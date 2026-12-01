## 1

Tarballs never change, and version lists change with every publish. Should both be cached the same way?

## 2

Put the tarballs behind a CDN: a copy at the edge can never go stale. For the version lists, a Cache is fast, but a cache-aside copy stays old until its TTL runs out. What if the publish itself put the new list in the Cache?

## 3

Send downloads through CloudFront to S3. Put a Load Balancer in front of two Go App Servers: the Registry API reads a Redis Cache, then PostgreSQL; the Publish API writes S3, then PostgreSQL, then the same Redis. Because every publish rewrites its own entry, the TTL no longer decides freshness, and you can raise it to an hour.
