# Editorial

## Where the load goes

Most requests never reach your servers. At peak, 300 part downloads and 100 part uploads a second go straight from the browser to S3 with a signed link. The app only sees two kinds of request: 50 link creations and 50 finished uploads a second.

A link creation is quick: a write to the database. A finished upload is not. Before its link goes live, the file is scanned, and a scan takes about 1.5 seconds at the median and up to about 4 seconds. Whoever waits for the scan holds a slot for all that time. At the median, 50 scans a second × 1.5 s keep about 75 slots busy. The hidden test adds 4 seconds to every scan for 40 seconds: then 50 × 5.5 s is about 275 slots busy, and any request that waits more than 5 seconds is given up by the browser.

## The reference design

The Client reaches S3 directly for the file parts, and the Link API (Go, 2 instances, behind an AWS ALB) for links and finished uploads. The Link API writes to PostgreSQL. For a finished upload it records the upload, publishes a scan job to an SQS queue and answers. Celery scan workers (3 instances, concurrency 64) take the jobs, call the scanner, and mark the link live in PostgreSQL.

It costs about $2,489 per month: S3 $1,697 (most of it the 100 part uploads a second, each billed as a write at $5.00 per million), PostgreSQL $260, the scan workers $210, SQS $157, the Link API $140 and the ALB $25. "A normal day" passes with no errors and a p95 of about 1,635 ms: the p95 is a finished upload's time until its link is live, which is mostly the scan. The Link API is about 1% busy; the scan workers about 45%.

"The scanning provider slows down" runs 120 seconds, with 4 seconds added to every scan from 20 s to 60 s, and allows a p95 of 60 s. It passes with no errors, no lost scans and a p95 of about 2,791 ms. The Link API doesn't notice: it answers a finished upload as soon as the job is in the queue. The scan workers rise to about 70% busy on average, and links go live a few seconds later than usual.

These props differ from their defaults:
- **Scan workers: 3 instances, concurrency 64** (defaults 2 and 8). A worker slot is held for the whole scan, and the slow test needs about 275 at once; 3 × 64 = 192 slots take most of it, and the queue holds the rest for a few seconds. With 2 instances (128 slots) the test still passes, but the workers are about 93% busy and the p95 grows to about 11.4 s. A scan slot mostly waits on the provider, so a high concurrency is cheap.

For the cost challenge, a proof design costs about $1,962, 79% of the reference. Both designs pay a write price for every uploaded part, which is most of either bill.

## Why the first try breaks

The obvious first design has the same direct S3 path, ALB, Link API and PostgreSQL, but the Link API calls the scanner itself, inside the finished-upload request, and answers when the link is live. It costs about $2,122 per month. It passes "A normal day" with a p95 of about 1,511 ms and about 0.017% errors (the slowest scans already brush the browser's 5-second limit). The Link API is about 63% busy: its 128 slots spend most of their time waiting on scans.

The slow scanner breaks it. Each finished upload now holds a Link API slot for 5 seconds or more. 50 a second need more slots than the Link API has, so requests queue behind them and the browser gives up after 5 seconds. About 3.285% of all requests fail, against a limit of 0.1%. The Link API averages about 78% busy over the 120-second run, although the slowdown is only a third of it. Nothing broke on your side: an outside service got slower, and your app held its threads while it waited.

The lesson: the app's job is to sign and record. The bytes go straight to object storage, and anything slow that doesn't need to happen while the user waits, like a malware scan, goes through a queue to workers sized for it.

## What the simulator leaves out

The byte transfer itself is barely modelled: a part upload costs one object storage write and a part download one read plus the transfer price of a small response, whatever the part's real size, and network bandwidth isn't simulated. That is why, in both designs, the bytes never touch your servers: the route sends file parts straight to object storage, so the problem can't show what proxying gigabytes through an app server would cost (in real life, network cards and long-held connections). Signing a link is a write to the database here; real signing is a local computation with a secret key. The scan's size-dependent time is a single latency curve, and the provider's verdict (clean or infected) isn't simulated.

## Things to try

- Remove the queue from the reference so the Link API scans inline, and run the hidden test. Which request types fail?
- Set the scan workers to 2 instances on the reference and run the hidden test. Watch the queue and the p95.
- Add a CDN in front of S3 for downloads. Do the downloads change anything you can measure here?
