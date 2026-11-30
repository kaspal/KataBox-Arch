# Editorial

## Where the load goes

Three loads share this platform, and each one breaks in its own way.

The connections. 3,000,000 devices each hold an MQTT connection. An EMQX instance holds up to 1,000,000, so three would do on a quiet evening, but a broker card can restart, and then every device on it drops at the same moment and wants back in. The cards left must have room for them, and they let them in at 10,000 new connections a second per instance.

The readings. 5,400 a second, each a small write to a time-series database. A Go ingest service with its default 2 instances is about 32% busy, and one InfluxDB node about 3%. They are steady work, not the lesson.

The commands. 600 a second. Each one is recorded, sent to its device, and marked as delivered when the device acknowledges it. Whoever sends it holds a slot until the acknowledgement comes back: about 120 ms at the median over a home network, up to about 800 ms, and much longer when home networks slow down.

## The reference design

The devices connect to 5 EMQX broker cards of 1 instance each, with the Devices client's Reconnect jitter set to 30 s. Readings go to a Go ingest service (2 instances) and InfluxDB. The phone app reaches an AWS ALB and the Command API (Go, 2 instances), which records the command in PostgreSQL, publishes it to a RabbitMQ queue and answers. Celery dispatchers (4 instances, concurrency 64) take each command from the queue, send it to the device, wait for the acknowledgement and mark it delivered in PostgreSQL.

It costs about $1,449 per month: $350 for the five broker cards, $280 for the dispatchers, $260 for PostgreSQL, $184 for InfluxDB, $140 each for the ingest service and the Command API, $70 for RabbitMQ and $25 for the ALB. "A normal evening" passes with a p95 of about 254.2 ms and no errors. The p95 is a command's time until it is marked delivered: the queue, the dispatcher's own work and the device's acknowledgement.

Why these props:

- **5 broker cards of 1 instance** (the default is 2 instances). 5,000,000 slots for 3,000,000 devices, and 4,000,000 with a card down. A card is what restarts, so smaller cards make smaller storms: one card drops 600,000 devices, a fifth of the fleet. With 4 cards a restart would leave exactly 3,000,000 slots, with no room at all.
- **Reconnect jitter 30 s** (the default is 0). The 4 instances left accept 4 × 10,000 = 40,000 connections a second. 600,000 devices spread over 30 s come back at 20,000 a second, half of that, so none is refused.
- **Dispatchers 4 × 64** (the defaults are 2 and 8). A dispatcher slot is held for its own work (the worker's 100 ms), the device's acknowledgement and the database write: about 0.3 s, so 600 commands a second keep about 180 slots busy. 256 slots are about 70% busy on a normal evening. A slot that waits on a device does almost no work, so a high concurrency is cheap. With 2 instances (128 slots) the dispatchers can't keep up even on a normal evening: the queue grows and the p95 reaches about 11,164.5 ms.

"A broker node restarts for an upgrade" kills the first broker card at 20 s and brings it back at 50 s, in a 150-second run, with the connected target lowered to 75%. The connected share falls to 80% at the kill and climbs back as the 600,000 devices return over the next 30 seconds. No connection is refused, and the test passes with no errors and a p95 of about 254.2 ms.

"Home networks slow down" adds 2 seconds to every device acknowledgement from 20 s to 50 s, in a 120-second run, and allows a p95 of 20 s. The dispatchers are about 91% busy over the run; commands wait in the queue and are delivered a few seconds late. The phone got its answer as soon as the command was recorded. The test passes with no errors, nothing lost and a p95 of about 6,540.9 ms.

## Why the first try breaks

A common first try has the same brokers, ingest and databases, but leaves the devices' Reconnect jitter at 0 and lets the Command API deliver each command itself, with 4 instances instead of a queue and dispatchers. It costs about $1,239 per month and passes "A normal evening" with a p95 of about 134.9 ms: without a queue, a command is quicker, and the API's 256 slots are about 45% busy.

It fails both hidden tests, each for one of the lesson's reasons.

The broker restart: 600,000 devices reconnect in the same 100 ms. The 4 instances left accept about 4,000 in that moment and refuse the rest; the refused devices all try again a second later, together, and are refused again. About 96.293% of the test's requests are errors, nearly all of them those repeated refusals. The brokers had the room; the devices didn't give them the time. Jitter only helps if the window is wide enough: with 10 s (60,000 a second against 40,000) about 12.162% of requests still fail; 15 s (exactly 40,000 a second) passes with nothing to spare.

The slow home networks: every command now holds an API slot for more than 2 seconds. 600 a second need well over a thousand slots, the API has 256, and the phones' requests queue behind them until they time out. About 2.207% of the requests fail, against a limit of 0.1%. More API instances don't fix it at a sensible price: with 8 (about $1,519) about 1.951% still fail; 20 instances pass, at about $2,359, over the budget.

The point: a fleet over MQTT has two kinds of waiting. Devices waiting to reconnect must be spread out, so a broker restart is a slow refill instead of a storm. And the platform waiting for devices belongs in a queue with workers sized for it, so the phone gets its answer at once and a slow network delays commands instead of failing them.

## What the simulator leaves out

Devices don't send their readings over their MQTT connection here: readings go to the ingest service as requests, and the brokers only hold connections and carry the downstream messages. The device acknowledgement is an outside call, so a command to a device that is offline (for example, one still reconnecting after the restart) isn't held for it: real MQTT keeps it in the device's persistent session and delivers it on reconnect, which is what QoS 1 with a persistent session buys. The brokers' QoS setting, retained messages, shared subscriptions, and the cost of TLS handshakes during a storm aren't simulated either. Real devices also back off exponentially when refused; here they retry after a fixed backoff, spread over the jitter.

## Things to try

- Set the Reconnect jitter to 10 s on the reference and run the broker restart. How many errors?
- Move all five broker cards into one card of 5 instances. What does the restart do now?
- Remove the queue and give the Command API 8 instances. Run "Home networks slow down" and compare the errors and the bill.
