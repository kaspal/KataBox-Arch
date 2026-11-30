# Like Counters at Celebrity Scale

## The product

You run a photo-sharing app. Every post shows how many likes it has, and the number moves while people watch. Most evenings the likes are spread over a million posts. Then a celebrity with a hundred million followers posts a photo, and for the next half hour that single post takes almost half of all the likes on the platform, and almost half of all the views of a like count.

Every like is first written to a stream: the stream is the durable log of likes, which other teams read for analytics. Consumers read the log and keep each post's counter up to date. A like shows in the count when its consumer has written it.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 8,000 requests/s on an ordinary evening |
| p95 latency | 500 ms or less, from a like to the updated counter, and for a count read |
| Errors | 0.1% or less |
| Lost likes | none |
| Availability | 99.9% or more |
| Budget | $1,320 per month |

## The traffic

- **Like a post** (25%, 2,000 a second). The request may pass a load balancer and reaches an App Server, which publishes the like to a stream. A worker consumes it and writes the post's counter, either into a cache used as a store or into a database. Its latency is measured until the counter is written.
- **Read a post's like count** (75%, 6,000 a second). An App Server reads the counter, from a cache or from a database.

There are 1,000,000 posts. On an ordinary evening a few are more popular than the rest (a Zipf popularity of 1.0): the most popular post gets about 7% of the likes and of the reads. Both request types use the same keys: a post's likes and its count reads hit the same counter.

There are no outside services in this problem.

## The tests

One test is visible. You can run it as often as you like:

- **An ordinary evening**: the traffic above, at peak.

One more test is hidden, and you see only its name: **A celebrity posts a photo**. Your design has to pass both.
