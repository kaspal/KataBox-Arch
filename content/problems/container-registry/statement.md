# Container Registry

## The product

Your company runs its own container registry. CI jobs push new images to it, and 3,000 cluster nodes pull images from it to start containers. An image is a list of layers, and each layer is stored as a blob named by its content hash (its digest). A blob never changes: a new version of a layer is a new blob with a new name. Nodes fetch blobs in chunks of 16 MB.

To pull an image, a node first asks the registry which manifest a tag such as `api:prod` points to. Tags move, so this answer can change at any time. Then the node fetches every chunk of every layer the manifest lists.

Most days are quiet. Then a team deploys a new image to the whole fleet, and every node wants the same new layers at the same moment.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic on a normal day | 600 requests/s |
| p95 latency (until a chunk starts arriving) | 300 ms or less |
| Error rate | 0.1% or less |
| Availability | 99.9% or more |
| Budget | $3,600 per month |

## The traffic

There are three request types:

- **Pull a layer chunk** (80%, 480 per second). The request goes through optional edge cards to the registry's API, which reads the chunk from object storage. The registry holds 3,000,000 chunks (about 48 TB). Some images are far more popular than others (Zipf 0.9). A chunk is named by its digest and never changes, so the answer is cacheable.
- **Resolve a tag to a manifest** (17%, 102 per second). The registry API looks up the tag in a database. There are 200,000 tags (Zipf 0.9). The answer changes when a tag moves, so it is not cacheable.
- **Push a layer chunk** (3%, 18 per second). A CI job uploads a chunk. The registry API writes it to object storage and records it in a database.

There are no outside services in this problem.

## The tests

One test is visible. You can run it as often as you like:

- **A normal working day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **3,000 nodes roll out a new image**. Your design has to pass both.
