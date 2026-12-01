# Log Search

## The product

You run log search for an engineering team of a few hundred people. Every server ships its new log lines in batches, and each batch must be indexed so that engineers can search it: "every error from the payments service in the last ten minutes". Search is only useful if it is fresh. When something breaks, engineers search for what just happened, and a line that isn't in the index yet might as well not exist.

The hard days are the ones when a bad deploy goes out. Broken services log far more than usual, and at the same moment everyone opens the search page to find out why.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 800 requests/s |
| Index requests | 95% of requests |
| p95 latency (batches measured until searchable) | 1 s or less |
| Errors | 0.1% or less |
| Availability | 99.9% or more |
| Budget | $2,000 per month |
| Lost batches | None |

On the day of a bad deploy, the p95 may rise to 10 s: a new line must be searchable within 10 seconds even then.

## The traffic

Servers and engineers reach your App Servers, usually through a Load Balancer.

- **Index a batch of log lines** (95%). An App Server, the Collector, publishes the batch to a stream and answers at once. A Worker, the Indexer, takes the batch from the stream and writes it to a Search index. Latency is measured until the batch is in the index, not until the Collector answers. When a test ends, any batch not yet indexed counts at the age it has reached by then.
- **Search the logs** (5%). An App Server asks the Search index for the matching lines.

A Search card splits its index into shards. Each batch and each search lands on one shard, chosen by its key, and every shard has its own servers. A second Search card wired with Replicate is a replica: searches spread over both cards, and every write goes to the first.

No outside providers are involved.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal day**: the traffic above, at peak.
- **Everyone searches at once**: six times the usual searches, all test long.

One more test is hidden, and you see only its name: **A bad deploy floods the logs**. Your design has to pass all three.
