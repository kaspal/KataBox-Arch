# Editorial

## Where the load goes

The requests are light. 2,400 strokes and 600 board opens a second reach the Board service, which saves or reads them in PostgreSQL. A Go App Server with its default 2 instances is about 32% busy.

The connections are light too. 60,000 browsers hold about 20 KB each of a gateway's memory, about 1.2 GB in all, and one Socket.IO instance holds up to 100,000 connections.

The load is the messages the gateways send. Every update goes to everyone else on the same board. With n people on a board, each one receives n − 1 updates a second, and the board costs n × (n − 1) messages a second: the cost grows with the square of the board's size, not with the number of people. On a normal workday, boards of 4 make each connection receive 3 updates a second: 60,000 × 3 = 180,000 messages a second. A Socket.IO instance sends 50,000.

The hidden test "Workshop day: boards fill up" keeps the same 60,000 people but puts them on boards of 13: each connection receives 12 updates a second, four times as many. The gateways must now send 720,000 messages a second.

## The reference design

The browsers connect through an AWS NLB, which carries WebSockets, to 3 Socket.IO gateway cards of 7 instances each. The same load balancer sends the requests to the Board service (Go, 2 instances), which saves strokes and reads boards in PostgreSQL and publishes each stroke on a Redis Pub/Sub. A relay service (Go, 2 instances) consumes it and passes the stroke on toward the board's gateways.

It costs about $2,071 per month: $1,470 for the 21 gateway instances, $260 for PostgreSQL, $140 each for the Board service and the relay, $36 for the Redis Pub/Sub and $25 for the NLB. "A normal workday" passes with a p95 of about 1.0 ms and no errors.

Why 21 instances: they send up to 21 × 50,000 = 1,050,000 messages a second. On a normal workday that is about 17% used; in the workshop, 720,000 a second is about 69%. "Workshop day: boards fill up" passes with a p95 of about 1.0 ms and no errors: no update waits.

The gateways are sized by messages, not by connections: 21 instances could hold 2,100,000 connections, 35 times what is needed. That is the point of the problem. The reference keeps every gateway prop at its default; Messages per second stands for what one instance can send.

For the cost challenge, a proof design comes in at about $1,441, 70% of the reference. It runs 3 gateway cards of 5 instances (750,000 messages a second, about 96% used in the workshop), one Board service instance, one relay instance and Aurora PostgreSQL. It passes with almost nothing in hand.

## Why the first try breaks

A common first try sizes the gateways the way you would for a chat app, by connections: 60,000 fit on one instance, so 2 cards of 2 instances give room to spare and survive losing a card. Everything else is the same. It costs about $881 per month.

It passes "A normal workday": 4 instances send up to 200,000 messages a second, and 180,000 are needed, so nothing waits and the p95 is about 1.0 ms. That is 90% of what they can send, which the normal day doesn't punish.

The workshop breaks it. 720,000 messages a second meet 200,000 a second of sending capacity. The other 520,000 a second wait in the gateways' backlogs, and the backlog only grows: an update waits behind everything before it. The p95 reaches about 149,439 ms, more than two minutes, against a limit of 150 ms. No request fails and every person stays connected; cursors and strokes just arrive minutes late, which for a whiteboard is the same as broken.

Adding instances fixes it, but only enough of them: 2 cards of 7 (700,000 a second) still fall behind, with a p95 of about 1,635 ms. 3 cards of 5 (750,000 a second) pass, with little room left. The reference's 21 keep about 30% in hand for boards that are bigger still.

## What the simulator leaves out

Every connection receives the platform's average rate here; real boards differ, and one huge board (a company all-hands with hundreds of people) would also make its own gateway hot, which is why real systems spread a big board's viewers over several gateways and drop or merge cursor updates when a board is crowded. Real clients also throttle their own cursor updates under load. The relay's work of looking up which gateways hold a board's viewers, and the order of strokes on a board, aren't simulated. The gateways' memory and their CPU for TLS and heartbeats are left out too.

## Things to try

- Run "Workshop day: boards fill up" on the reference with 2 cards of 7 instances. How large does the p95 get?
- Move the 21 instances into one card. What changes in the workshop, and what would change if that card failed?
- On the first try, raise only one gateway card to 10 instances. Does the backlog go away?
