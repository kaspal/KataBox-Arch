## 1

During a rollout, how many different chunks do 3,000 nodes ask for? And how many times does each one get asked?

## 2

A chunk is named by its digest and never changes, so the first copy anyone fetched is right for everyone else. If the identical pulls reach the registry API, it has to carry the whole fleet. Stop them before they get there.

## 3

Put a CDN (CloudFront, with "Coalesce misses (stampede guard)" on) between the nodes and the Load Balancer, and wire the nodes only to the CDN. Layer chunks are answered at the edge; tag lookups and pushes pass through to the Registry API (Go, 2 instances), S3 and PostgreSQL.
