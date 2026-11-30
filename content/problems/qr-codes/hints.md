## 1

A code's image never changes once it is made, and the same image is loaded thousands of times. How many times does it really need to be drawn?

## 2

Every view that reaches an App Server costs a render and an object storage read. Put something in front that keeps the finished image, close to the viewers, for as long as the image stays the same: then a sudden crowd looking at one code costs you nothing. Keep a small App Server tier behind it for codes nobody has asked for lately.

## 3

Wire the clients to a CloudFront CDN with a TTL of 604,800 s (7 days, the longest it allows), then an AWS ALB, 2 Go App Servers with a service time of 30 ms, and S3. Wire the clients to the CDN alone, so every view passes it.
