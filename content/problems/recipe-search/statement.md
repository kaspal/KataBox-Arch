# Recipe Search

## The product

You run a recipe site with about 2 million recipes. The search box is the busiest part of it: people type a word, "garlic", "lentils", "no-bake", and expect a list of recipes that mention it anywhere in the title, the ingredients or the steps. The recipes live in a PostgreSQL database, and a nightly job can copy them anywhere you like, so the search results may be a day old. What people won't accept is a search box that spins, or fails, on the evenings when everyone is deciding what to cook.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 600 searches/s |
| p95 latency | 800 ms or less |
| Availability | 99.9% or more |
| Errors | 0.5% or less |
| Budget | $1,000 per month |

## The traffic

- **Search recipes by a word** (100%). The request may pass a load balancer and reaches your App Servers. They may read the results from a cache first (cache-aside). On a miss, the App Server runs the search on a Search Index or on the SQL Database, and the answer fills the cache. There are about 300,000 different searches, and the popular ones get a large share of them (a Zipf popularity of 1.0). A page of results is about 8 KB.

Where the search runs matters:
- **On the SQL Database**, a word anywhere in the text means `WHERE text LIKE '%garlic%'`. An ordinary index can't help with a leading wildcard, so each search reads every row: about 2.5 MB of recipe text. In the simulator, a SQL Database's time grows with the data a query reads, so a search takes about 200 ms at the median, where a lookup by key takes 5 ms.
- **On a Search Index**, the words are already indexed, and a search takes about 20 ms at the median.

A Search Index card is one node. Its **replicas** setting is a note the simulator doesn't model: to have a second copy that keeps serving when a node is lost, add another Search Index card and join the two with a Replicate edge. Reads spread over both.

There are no outside services in this problem.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal evening**: the traffic above, at peak.
- **A search node goes down**: the first Search Index card dies 20 s in and doesn't come back. Errors up to 2% are allowed in this test, and availability down to 98%, while health checks notice the dead node.

One more test is hidden, and you see only its name: **Sunday evening: three times the searches, for new dishes**. Your design has to pass all three.
