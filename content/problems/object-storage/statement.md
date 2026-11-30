# Object Storage Service

## The product

You run your company's own object storage service for one region, the way a cloud provider runs S3. Customers create buckets and read, write and check objects by key over an HTTP API. The bytes live on data nodes. Every object also has a row in a key index: which bucket and key it is, its size and version, and which data nodes hold its bytes. Every request reads or writes that index before it touches any bytes.

A write takes three steps. The front-end reserves the key in the index, stores the bytes on a data node, and then commits the new version in the index. A read looks up the key in the index and then fetches the bytes. A metadata check (a HEAD request) only reads the index.

Customers don't spread their traffic evenly. Sometimes one customer points a whole fleet of log shippers or backup jobs at a single bucket.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic on a normal day | 6,000 requests/s |
| p95 latency (until the answer starts) | 400 ms or less |
| Error rate | 0.1% or less |
| Availability | 99.9% or more |
| Budget | $4,800 per month |

## The traffic

There are three request types. All of them use the same 500,000,000 object keys; some objects are much busier than others (Zipf 0.8).

- **Read an object** (60%, 3,600 per second). Through optional edge cards to the front-end, which looks the key up in the index and reads the bytes from a data node.
- **Write an object** (30%, 1,800 per second). The front-end writes the index (reserve the key), writes the bytes to a data node, and writes the index again (commit the version).
- **Check an object's metadata** (10%, 600 per second). The front-end reads the index only.

The key index may be a SQL or a NoSQL database. The data nodes are object storage cards. There are no outside services in this problem.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **One customer floods a single bucket**. Your design has to pass both.
