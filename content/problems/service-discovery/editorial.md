# Editorial

## Where the load goes

The load is small: 1,000 quotes a second. A Go App Server spends about 5 ms on a quote and the Price DB about 5 ms on the write, so a quote served in us-east takes about 15 ms and holds one App Server slot for that long. About 15 slots are busy on average, and two instances have 128.

The standby is different. Its write to the Price DB crosses from us-west to us-east and back, 70 ms each way, so a quote takes about 150 ms there. At 1,000 quotes a second that keeps about 150 slots busy, ten times as many as in us-east. The standby must be sized for that, and normal traffic must stay away from it: if half the quotes went to us-west, the p95 would be the slow half.

The hard part is the registry's TTL. A caller keeps the registry's answer for the TTL and uses it without asking again. That one number decides both failures:
- **The registry goes down.** A caller whose answer is still within its TTL keeps working. One whose answer expires can't look Pricing up, and fails. With answers of every age, the share of callers that has lost its answer grows from 0 to 100% over one TTL.
- **An instance dies.** Health checks notice within a few seconds, and the registry starts answering with the standby. But callers that already hold the old answer keep calling the dead instance until it expires, so the share still going there shrinks from 100% to 0 over one TTL.

A longer TTL helps the first case and hurts the second. The answer is a TTL between the two.

## The reference design

The callers (a Client card) look Pricing up in a Route 53 DNS card, the service registry, with Routing set to Failover and a TTL of 30 s. It is wired first to "Pricing, main", 2 Go App Server instances in us-east, and then to "Pricing, standby", 4 Go instances in us-west. Both write to the Price DB, one PostgreSQL card in us-east.

It costs about $691 per month: $280 for the standby, $260 for the Price DB, $140 for the main instances and $11 for the registry. On "A normal day" every quote goes to us-east: the p95 is about 28.8 ms with no errors, and the main instances are about 11% busy. The standby is idle.

"The main Pricing instance dies" kills the main card 20 s in, for good, in a run of 300 s. For the next few seconds, until health checks agree it is down, every quote fails. Then the registry answers with the standby, and the callers still holding the old answer drift over as it expires, all of them within 30 s. The run ends at about 5.6% errors, under the 10% limit, with a p95 of about 168 ms. The standby is about 49% busy carrying everything.

"The registry is down for 20 s" stops the registry from 20 s to 40 s. Answers expire at a steady rate, so by the end of the outage about two thirds of the callers have lost theirs; when the registry is back, every caller resolves again. The run ends at about 5.5% errors, under the 10% limit.

Two props differ from their defaults:
- **Registry TTL 30 s** (default 300 s). It has to be longer than the outage it rides out, and short enough to move callers off a dead instance well within a minute. In tuning, the window that passed both tests was narrow: 15 s failed the registry outage (about 10.4% errors), 20 s passed it (8.3%), 55 s still passed the instance test (9.8%) and 60 s failed it (10.6%). 30 s leaves both tests at a little over half their limit.
- **Registry routing Failover** (default Round robin). Round robin spreads quotes over both Pricing cards. Half of them then pay the trip across Regions, and "A normal day" fails with a p95 of about 164 ms. Failover sends everything to the main instance while it is healthy.

The standby has 4 instances (default 2) because each of its quotes holds a slot for about 150 ms. With 3 it passes too, at about 66% busy; 4 leaves room for a busier day.

## Why the first try breaks

The obvious first try knows that a dead instance should leave rotation fast, so it sets the registry's TTL to 5 s. Everything else is the same as the reference, at the same $691. It passes both visible tests: the same 28.8 ms on a normal day, and only about 1.5% errors when the main instance dies, because callers move over within seconds.

Then the registry goes down for 20 s. After 5 s every cached answer has expired, and for the remaining 15 s no caller can find Pricing at all. The run ends at about 14.7% errors, well over the 10% the test allows. The instances were healthy the whole time; the callers just couldn't find them.

The opposite mistake is leaving the TTL at its default of 300 s. It rides out the registry outage easily (about 0.5% errors), but when the main instance dies, most callers keep calling it for minutes: about 50% of the quotes in the five-minute run fail.

The point is this: a DNS TTL is a trade-off, not a speed setting. It is how long callers can live without the registry, and also how long they keep calling something that has gone. Choose it from both: longer than the registry outages you expect, shorter than the time you can afford to send traffic to a dead instance.

## What the simulator leaves out

The simulator treats the callers' cached answers as having evenly spread ages, so the shares above grow and shrink in straight lines; real clients and resolvers are lumpier, and some ignore the TTL altogether. Real discovery systems often avoid the trade-off in other ways: callers keep their last known answer when the registry is unreachable (stale-if-error), registries push changes to callers instead of waiting for a TTL, and a load balancer or a service mesh retries a failed call on another instance. Round-robin DNS here learns of a dead target from health checks at once, without waiting for the TTL; a real one doesn't. Moving back to the main instance after it recovers is not tested.

## Things to try

- Set the TTL to 15 s and run the hidden test, then 60 s and run "The main Pricing instance dies". Watch the error line in Results fall in a straight line after the switch.
- Set Routing to Round robin and run "A normal day". Compare the p95 with the main instance's own latency.
- Cut the standby to 2 instances and run "The main Pricing instance dies". Each of its quotes holds a slot ten times longer than in us-east; watch its queue.
