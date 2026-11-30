# Link Previews

## The product

You run the backend of a team chat app. When someone posts a link, the chat shows a small card under it: the page's title, a short description and a picture. To build that card, your Unfurl Service fetches the linked page and reads its tags. The same links get posted again and again: a news story, a release note, a meme that goes around every team. A preview an hour old is fine. A preview is also optional: if a site doesn't answer, the message is shown with a plain link. What is not fine is a chat where messages with links hang, or fail, because some website is slow.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 requests/s |
| p95 latency | 1,000 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $500 per month |

## The traffic

- **Show a preview for a posted link** (100%). The request may pass a load balancer and reaches your App Servers. They may read the preview from a cache (cache-aside). On a miss, the App Server fetches the linked site, and its answer fills the cache. Fetching the site is optional: if the call fails or the App Server stops waiting for it, the message is shown without a preview, and that is not an error. There are 2 million different links, and a few popular ones get a large share of the posts (a Zipf popularity of 1.1). A preview is about 2 KB.

The linked sites answer in about 200 ms at the median, with a slow tail that reaches 1,500 ms at p99. An App Server keeps its slot for the whole fetch, unless it gives up on the call first.

## The tests

One test is visible. You can run it as often as you like:

- **A busy afternoon**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Linked sites hang for 30 s**. Your design has to pass both.
