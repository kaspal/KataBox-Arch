# Avatar Service

## The product

You run the profile pictures for a social app. Every feed item, comment and chat message shows the author's avatar, so a single page asks for dozens of them. Each avatar is a small image of about 8 KB, and it changes only when its owner uploads a new one. Uploads are rare: a person picks a photo of about 1 MB, and a Worker crops and resizes it into the small sizes the app shows.

People see an avatar on every screen they open. If avatars load slowly, or fail, the whole app looks broken.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 6,000 requests/s |
| Avatar reads | 99% of requests |
| p95 latency | 200 ms or less |
| Availability | 99.9% or more |
| Budget | $24,000 per month |
| Lost uploads | None |

## The traffic

- **Show an avatar** (99%). The app fetches one avatar image. There are 10 million avatars, and a few of them, the people who post and chat the most, are asked for far more often than the rest (a Zipf 1.0 popularity). The images live in object storage, and the response is cacheable: a CDN may serve it, or object storage can answer the request itself.
- **Upload a new avatar** (1%). The upload passes an edge component such as a Load Balancer and reaches the Upload API, an App Server. It writes the 1 MB original to object storage and publishes a resize job to a broker. A Worker takes the job, resizes the photo and writes the small images back to object storage. This type is measured to completion, until the small images are stored.

Object storage answers a read in about 50 ms at the median, with a slower tail.

## The tests

One test is visible. You can run it as often as you like:

- **Normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **Morning rush (×3.5 for 20 s)** and **A new CDN starts empty**. Your design has to pass all three, with errors under 0.1%.
