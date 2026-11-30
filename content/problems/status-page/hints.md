## 1

Why does a company have a status page at all? Think about the moment it matters most. What else is broken at that moment, and does your page need any of it?

## 2

A status page must not share anything with the product it reports on. Keep its data in a store of its own, not in the product's database, and keep the flood of visitors away from your servers: 200 pages that change every few seconds are easy to cache at the edge.

## 3

Put a CloudFront CDN with a TTL of 30 s in front of an NGINX Load Balancer and one Go App Server of its own. Store the pages and the monitors' results in S3 Object Storage, not in PostgreSQL. Wire the Client only to the CDN.
