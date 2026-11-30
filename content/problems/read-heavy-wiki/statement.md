# Read-Heavy Wiki

## The product
You run a large community wiki: a million articles, written and corrected by volunteers. Almost everyone who visits only reads. Most readers are not signed in, and every one of them sees the same page for an article. Signed-in readers see their own menus, watchlist and settings on the page, so a shared copy of the whole page can't serve them, but the article's text is the same for them too.

An article is about 48 KB of text, stored in an SQL database. When an editor saves a change, the new text goes to the database's primary. Readers expect to see the change straight away: an editor who saves and reloads must not see the old text, and nor should anyone else. The wiki asks the CDN to drop an article's copy whenever it changes, so an edge copy never shows an old page for long.

## What you must meet
| Goal | Target |
| --- | --- |
| Peak traffic | 4,000 requests/s |
| Reads | 99.8% of requests |
| p95 latency | 150 ms or less |
| Availability | 99.9% or more |
| Errors | 0.5% or less |
| Stale reads | 2% or less |
| Budget | $14,000 per month |

## The traffic
Every request may pass edge components, such as a CDN and a load balancer, and then reaches a wiki App Server.
- **Read an article, anonymous** (85.8%). The App Server may look in a cache, then reads the article from the SQL database. The page is the same for every anonymous reader, so it is cacheable at the edge.
- **Read an article, signed in** (14%). The same reads, but the page is built for one reader, so it can't be cached at the edge.
- **Save an edit** (0.2%). The App Server writes the new text to the SQL database's primary, and may then write it to a cache.

There are 1,000,000 articles, and the famous ones get most of the reads (a Zipf popularity of 1.0); they are also the ones edited most. A read is stale when it returns an article's text from before its latest saved edit. Stale reads are counted where your cache or your database answers; copies at the CDN are not counted, since the wiki drops them on every edit.

## The tests
One test is visible. You can run it as often as you like:
- **A normal evening**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A famous person dies** and **Editors rush to update the story**. Your design has to pass all three.
