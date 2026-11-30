# Package Registry

## The product

You run the public registry for a programming language's packages. Every install asks the registry which versions of a package exist, then downloads the tarball of the version it picked. Authors publish new versions all day. A tarball never changes once it is published, but a package's version list changes with every publish. When an author ships a fix, the next install around the world should pick it up within seconds, not after a cache somewhere expires.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 2,000 requests/s |
| Reads | 99.9% of requests |
| p95 latency | 80 ms or less |
| Availability | 99.9% or more |
| Budget | $4,500 per month |

A version lookup is stale when it answers from a copy of the version list that is older than the package's latest publish. On release day, at most 2% of lookups may be stale.

## The traffic

- **Resolve a package's versions** (50%). Package managers reach an App Server, the Registry API, usually through a Load Balancer. The App Server may look in a Cache first, and otherwise reads the version list from a SQL database. There are 500,000 packages, each version list about 20 KB, and their popularity follows a Zipf 1.1 curve: a few hundred packages get most of the installs.
- **Download a tarball** (49.9%). The package manager fetches the file from object storage, directly or through an edge component such as a CDN. There are 2 million tarballs, with the same kind of popularity curve. A tarball never changes.
- **Publish a version** (0.1%). An author's upload reaches an App Server, which stores the tarball in object storage, writes the new version to the SQL database's primary, and may then write the new version list into the Cache. Publishes can run on an App Server of their own, the Publish API. Popular packages publish a little more often than others.

Object storage answers in about 50 ms at the median, with a slow tail. The App Server keeps its slot while it waits for its calls.

## The tests

One test is visible. You can run it as often as you like:

- **Normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Release day: a wave of publishes**. Your design has to pass both.
