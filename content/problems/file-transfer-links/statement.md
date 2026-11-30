# Large File Transfer Links

## The product

You run a service for sending large files, from a few hundred MB to tens of GB. A sender uploads a file and gets a link; the recipients open the link and download it. Your servers never carry the bytes. The app hands out signed links, short-lived URLs for one file in object storage, and the sender's and recipients' browsers move the file, in parts of 16 MB, to and from object storage directly.

Before a link goes live, the uploaded file must be checked for malware. You use an outside scanning provider for that. A scan is slow: about 1.5 seconds at the median, up to about 4 seconds for large files. The provider takes at most 300 scans a second.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 500 requests/s |
| p95 latency (for a finished upload, until its link is live) | 10 s or less |
| Error rate | 0.1% or less |
| Availability | 99.9% or more |
| Lost or dead-lettered scans | none |
| Budget | $1,600 per month |

## The traffic

There are four request types:

- **Download a file part with a signed link** (60%, 300 per second). Through optional edge cards straight to object storage. There are 5,000,000 file parts, and recent files are downloaded more (Zipf 0.9).
- **Upload a file part with a signed link** (20%, 100 per second). Through optional edge cards straight to object storage.
- **Create a share link** (10%, 50 per second). The app records the link and signs it, in a database.
- **Finish an upload** (10%, 50 per second). The sender's browser tells the app that every part is in. The app records the upload in the database, the file is sent to the scanning provider, and then the link is marked live in the database. The request may hand off to a broker and its consumers before the scan, or do the scan itself. Its latency is measured until the link is live.

The scanning provider is an outside service, with the latency and limit above.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The scanning provider slows down**. Your design has to pass both.
