## 1

Almost every request asks for the same small file that was asked for a second ago, and it changes only when its owner uploads a new one. Does object storage need to answer every one of them?

## 2

Object storage has a limit on how many reads it serves at once. Find how busy it is on a normal day, then multiply the reads by 3.5. Put something in front of it that answers repeated reads close to the user, so only the first read of an avatar, and the rare ones, reach storage.

## 3

Wire the Client to a CDN (CloudFront) for avatars, with S3 as its origin, and keep a separate path for uploads: Load Balancer, a Go Upload API, an SQS Queue and a few Celery Resizer instances (about 4 at the default concurrency of 8). The CDN's default TTL is fine: a new avatar gets a new file name, so a cached copy is never wrong.
