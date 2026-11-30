# A/B Test Assignment

## The product

You run the experiment platform of a large shopping site. Product teams test changes on real users: half of them see the new checkout button, half see the old one. Every page the site serves first asks your service which variant of each running experiment this user is in, and the page waits for the answer. A user must get the same variant on every page view, or the experiment's numbers mean nothing. Each page also records what the user saw: an exposure. The browser collects exposures and sends them in batches, and the data team analyses them later in the data lake. An exposure that is lost makes the results wrong, but nobody needs it within the second.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 10,000 requests/s |
| p95 latency | 100 ms or less |
| p99 latency | 1,000 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $1,200 per month |
| Lost messages | None |

## The traffic

- **Pick the variants for a page view** (98%). The request may pass a load balancer and reaches your App Servers. They may read the user's stored assignment from a SQL or NoSQL database. They don't have to: an App Server can also compute the variant itself, by hashing the user's id with the experiment's id into a bucket, using experiment rules it keeps in memory. The rules change a few times a day; a Config card (LaunchDarkly, AWS AppConfig or Unleash) can deliver them to the App Servers, beside the request path, not on it. There are 5 million active users.
- **Log a batch of exposures** (2%). A batch of about 16 KB arrives at your App Servers. If an App Server hands it to a stream or a queue, a Worker takes it and writes it to its store. With no stream or queue, the App Server writes it itself, and the answer waits for it. The store may be a Lakehouse Table (where the data team works), or a SQL or NoSQL database. Latency is measured until the batch is stored.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Three more tests are hidden, and you see only their names: **A big launch: 2.5 times the traffic for 30 s**, **The database is down for 20 s** and **The lake table is slow for 20 s**. Your design has to pass all four.
