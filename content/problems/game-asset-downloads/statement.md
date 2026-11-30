# Game Asset Downloads

## The product

You run the download service behind a game store's launcher. The store sells about 300 games, and every game's files are split into chunks of 8 MB: 2,000,000 chunks, about 16 TB in all. When a player installs a game or a patch, the launcher first asks your Update API which chunks the new build needs, then downloads the chunks it doesn't have yet.

A chunk never changes once it is released. A patch that fixes a file ships the fixed file as new chunks, under new names (each name is a hash of the chunk's bytes), and the new build's manifest points at them. Only the manifests change, and they live in a database behind the Update API.

Most evenings are calm. On the day a big game releases a patch, millions of players start the same download within hours, and a download that stalls is the first thing they post about.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 3,000 requests/s |
| p95 latency | 200 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $11,000 per month |

## The traffic

There are two request types:

- **Download a file chunk** (97% of the requests, 2,910 a second). Through optional edge cards to object storage, which holds every chunk. A few chunks, those of the newest patches of the most played games, are asked for far more often than the rest (a Zipf 0.9 popularity over the 2,000,000 chunks). The answer is cacheable: a CDN can serve it.
- **Check for updates** (3%, 90 a second). Through optional edge cards to the Update API, an App Server, which reads the build's manifest from a database. There are about 20,000 manifests (games, platforms and branches).

Object storage answers a read in about 50 ms at the median, with a slower tail.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Patch day**. Your design has to pass both.
