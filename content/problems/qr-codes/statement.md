# QR Codes

## The product

You run a QR code service. Shops, restaurants and event organisers sign up, type a link, and get a code. They put the code's image on their web pages, in their emails and in their apps, with a plain image link that points at your service. So every time someone opens one of those pages or emails, the image loads from you.

A code is made once, and it never changes after that. Your App Servers draw it: they read the code's settings from object storage and render the PNG. Rendering is not free. It takes an App Server about 30 ms of work, and it keeps its slot for the whole request, the object storage read included.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 2,000 requests/s |
| Image views | 99.5% of requests |
| p95 latency | 300 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $7,500 per month |

## The traffic

- **Show a code's image** (99.5%). The request may pass edge components such as a CDN or a load balancer, then reaches an App Server, which reads the code from object storage and renders the image. The answer is the same for everyone and is cacheable. There are 5 million codes, and the popular ones (a big chain's menu, a festival's tickets page) get most of the views (a Zipf popularity of 0.9).
- **Create a code** (0.5%). An App Server renders the new code and writes it to object storage.

Set your App Servers' service time to the 30 ms it takes to render a code.

## The tests

One test is visible. You can run it as often as you like:

- **Normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **A campaign email goes out**. Your design has to pass both.
