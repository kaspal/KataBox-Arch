# Content Tagging

## The product

You run a photo-sharing app. When someone uploads a photo, an image classifier looks at it and adds tags such as "beach", "dog" or "birthday cake", so people can later search their library and the app can group photos into albums. You host the classifier yourself on NVIDIA Triton, on one GPU server today. Nobody waits for the tags: the upload is done once the photo is safely stored, and it is fine if the tags show up a little later. But a failed upload is a lost memory, and every photo must be tagged in the end.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 250 uploads/s |
| p95 completion latency | 5 s or less (photo stored and tagged) |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost messages | None |
| Budget | $6,500 per month |

## The traffic

There is one request type.

- **Upload a photo** (100%). The upload may pass a load balancer and reaches your App Servers. The App Server stores the photo in Object Storage. Then the photo goes to a Model Inference card with Model type set to Classifier, and the tags it returns are written to a NoSQL Store. The App Server can make these two calls itself, or publish the photo to a broker for a Worker to make them.

Latency is measured to completion: from the moment the upload arrives until its tags are stored. For the classifier, a photo is about 600 tokens of image patches on average (up to about 1,000), and the answer is one label set. On Triton a photo takes about 130 ms, and each GPU instance works on up to 64 photos at once (its Batch slots per GPU). A caller keeps its slot for the whole call.

The model step is required: every photo must be tagged.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Midnight on New Year's Eve**. Your design has to pass both.
