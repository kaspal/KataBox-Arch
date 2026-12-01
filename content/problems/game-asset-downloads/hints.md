## 1

On patch day, how many times does object storage have to send out the same chunk? And when a chunk can never change, how long may a copy of it be kept?

## 2

A CDN only helps with the chunks it still holds. With 2,000,000 chunks, most of them are asked for only now and then: if a copy expires after a minute, the next request for that chunk goes back to object storage. Object storage has a limit on the reads it serves at once, and patch day multiplies the downloads. Make sure only the first request for a chunk, not one every minute, reaches it.

## 3

Wire the launchers to a CDN (CloudFront) alone, with S3 as its origin for chunks, and let the CDN pass update checks on to a Load Balancer, a Go Update API and PostgreSQL. Raise the CDN's TTL to a week (604,800 s): a chunk's name changes whenever its bytes do, so a cached copy is never wrong, and a fixed file reaches players through the new manifest, which isn't cached.
