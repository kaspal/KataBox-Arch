# Editorial

## Where the load goes

Almost none of it is messages. 10,000,000 users each receive a status change about every 200 seconds: 10,000,000 ÷ 200 = 50,000 messages a second, which one Phoenix instance (50,000 a second) could push alone. The requests are light too: 4,500 friend-list reads and 500 status changes a second.

The load is the connections themselves. Each one holds about 20 KB of a gateway's memory, idle or not: 10,000,000 × 20 KB is about 200 GB. A Phoenix instance allows 1,000,000 connections, but with the default 8 GB of memory it can hold only 8 GB ÷ 20 KB = 400,000. Presence at this size is a memory problem.

The hidden test is about the moment those connections move. A gateway restarts during a deploy: every user on it drops at once and wants back in. The other gateways need room for them, and they need to let them in at a pace they can manage: each instance accepts 2,000 new connections a second.

## The reference design

The Client (a mobile app) connects through an AWS ALB to 5 Phoenix WebSocket Gateway cards of 3 instances each, with Memory raised to 32 GB, so each instance holds its full 1,000,000 connections. That is 15,000,000 slots for 10,000,000 users, 67% full. The Client's Reconnect jitter is set to 120 s. The requests go to 2 Go App Servers, which read and write status in a Redis store and publish changes to a NATS topic; 3 Celery notifier instances with a concurrency of 32 consume it. This costs about $1,519 per month: $1,050 for the 15 gateway instances, $210 for the notifiers, $140 for the App Servers, $70 for NATS, $25 for the ALB and $24 for Redis.

Why these numbers:

- **Memory 32 GB.** 32 GB ÷ 20 KB is 1,600,000, so the instance's own limit of 1,000,000 applies. With the default 8 GB the same 15 instances hold 6,000,000: the reference fails "A normal evening" with 95.3% of its connection attempts refused.
- **5 cards of 3.** The test kills a whole card, so size for losing one: 4 cards left hold 12,000,000. With 4 cards of 3 ($1,309), only 9,000,000 fit after the restart, and 17.3% of the requests fail.
- **Reconnect jitter 120 s.** A dead card drops 2,000,000 users. The 12 instances left accept 12 × 2,000 = 24,000 a second. Spread over 120 s, the users come back at about 16,700 a second, about 70% of that, so none is refused.
- **Notifiers 3 × 32.** A status change holds a notifier slot for about 0.12 s; 500 a second need about 60 slots, and 96 keep them about 62% busy.

"A normal evening" passes with a p95 of about 7.6 ms and no errors, with every user connected.

"A gateway restarts during a deploy" kills the first gateway card at 20 s and brings it back at 50 s, in a run of 180 seconds, and lowers the connected target to 70%. The connected share drops to 80% at the kill and climbs back as the 2,000,000 users return over the next two minutes. No attempt is refused: no errors, and a p95 of about 7.9 ms.

For the cost challenge, a proof design comes in at $1,110, 73% of the reference's cost, under the 75% target. It keeps 32 GB gateways and the 120 s jitter but runs 13 gateway instances (two cards of 2, three of 3), one App Server, one notifier instance with a concurrency of 32, a Redis Pub/Sub topic, a smaller Redis store and an AWS Global Accelerator in front. With 13 instances it has less room: losing a card of 3 leaves 10,000,000 slots for 10,000,000 users.

## Why the first try breaks

A common first try has the same platform, with the same 15 gateway instances, the same memory and the same back end, but leaves the Client's Reconnect jitter at 0. It costs the same $1,519 and passes "A normal evening".

When the first card dies, its 2,000,000 users all try to reconnect in the same 100 ms. The survivors accept 24,000 a second, about 2,400 in that moment, and refuse the rest. The refused users wait the Client's 1 s backoff and try again, all together again, and are refused again. 99.5% of the test's requests are errors: almost all of them are those repeated, refused reconnects. The gateways had the room; what they didn't have was the time.

Jitter only helps if the window is wide enough. With 30 s, the users come back at about 67,000 a second, almost three times what the survivors accept: 50.6% errors. With 60 s, about 33,000 a second: 19.7% errors. With 90 s (about 22,000 a second, just under 24,000) the test passes, with little to spare.

The point is this: ten million idle connections are sized by memory, with a card's worth of room to spare, and the reconnect window must satisfy dropped users ÷ window ≤ the survivors' accept rate. The wider window costs nothing but time: the users of the restarted card wait up to two minutes for their dots.

## What the simulator leaves out

Real clients also back off exponentially when refused; here they retry after a fixed backoff, spread over the jitter. A real deploy restarts gateways one by one and can drain connections slowly before stopping; here one card dies at once. Each user receives status changes at the platform's average rate: who is friends with whom, and the fan-out of one change to many friends, are not modelled. The ALB's own connection limits, TLS handshake cost, mobile networks dropping connections and the heartbeats that keep idle connections alive are not simulated either.

## Things to try

- Set the Client's Reconnect jitter to 60 s on the reference and run the gateway test. How many errors?
- Keep jitter at 120 s but raise New connections per second on each gateway. How narrow can the window get?
- Set the gateways' Memory back to 8 GB and run "A normal evening". How many instances would you need instead?
