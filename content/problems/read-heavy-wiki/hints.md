## 1
Nearly every request is a read, and most readers get exactly the same page. How many of those reads need to reach your database, or even your App Servers?

## 2
Anonymous pages are identical for everyone, so an edge cache can answer them before they reach you. Signed-in readers can't use a shared page, but they can share the article's text: keep it in an in-memory cache in front of the database. When an editor saves, write the new text into that cache as well, so nobody reads the old copy from it. Read replicas would spread the reads too, but a replica runs a little behind the primary.

## 3
Wire the readers to a CloudFront CDN alone, then an AWS ALB, 2 Node.js App Servers, a Redis Cache and PostgreSQL. The App Servers read through the cache (cache-aside) and write every edit to the database and then to the cache. Give the CDN a TTL of 5 s, the statement's limit, and turn on "Coalesce misses (stampede guard)"; the defaults are enough for every other card.
