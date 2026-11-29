# Editorial

## Where the load goes

At peak, the 50 customer keys send about 2,970 requests/s between them, close to 59 each. The misbehaving key adds about 30 more. That is easy work for two App Servers and one PostgreSQL database. The danger is not the total; it is that a single key can multiply its rate without warning. In "One key floods the API" the bad key sends 300 times its usual rate, about 9,000 extra requests/s. Everything behind the edge is shared, so if those calls get in, they take the threads that real customers need.

## The reference design

A Rate Limiter (Envoy) sits at the edge with a limit of 200 requests/s per key and a burst of 400. Behind it are 2 Go App Servers and one PostgreSQL database. The whole design costs about $430 per month.

Because the Rate Limiter keeps one token bucket per key, the flood drains only the bad key's bucket. Its extra calls are shed at the edge, which the judge counts as a success, and the App Servers never see them. The other 50 buckets stay full.

On "Every customer's launch day (×2 for 15 s)", each customer peaks near 119 requests/s. That is well inside the 200 limit, so nobody real is turned away.

## Why the first try breaks

The usual first try puts a Load Balancer in front of 2 Go App Servers and PostgreSQL. It passes a normal day. During the flood, the Load Balancer forwards every call, the App Servers saturate, and about 22% of everyone's requests fail. The honest customers pay for one key's behaviour.

The opposite mistake is a tight limit with a small burst. A Rate Limiter at 100 requests/s per key looks safe on a normal day, since 59 is below 100. On launch day each customer needs about 119, 19 a second over the limit. The burst is what decides the outcome. Each bucket holds up to the burst in spare tokens, and it is full when the spike starts. Over the 15 seconds a customer goes about 285 calls over the limit. With the default burst of 100 the bucket runs dry, the limiter sheds legitimate calls, and about 4.4% of the run fails, each shed call counting as an error. A burst of 300 still fails, at about 0.36%. A burst of 400 holds the whole spike: 0.004% errors, under the 0.1% limit. That only works because the spike is short; at 19 calls a second over, 400 tokens last about 21 seconds. Leave headroom above a real customer's busiest moment, not their average, either in the limit or in a burst that covers the whole spike.

## Things to try

- Lower the per-key limit to 100 and run launch day. Then lower the burst to 100 and run it again.
- Set the burst to 1 and run a normal day. Requests don't arrive evenly spaced, so even a limit far above 59 starts shedding real calls.
- Replace the Rate Limiter with a Load Balancer and add App Servers until the flood passes. Compare the cost.