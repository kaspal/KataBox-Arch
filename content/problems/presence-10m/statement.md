# Presence for 10 Million Users

## The product

You run presence for a large messaging app: the green dot that says a friend is online. While the app is open on a phone, it holds a WebSocket connection to your platform, and in the evening 10 million people have it open. Almost all of those connections are idle: a user hears about a friend's status change only now and then. When someone changes their status, the change is published and sent to their friends. A user whose connection has dropped sees stale dots and gets no messages, so almost everyone must stay connected, even while you deploy.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 5,000 requests/s and 10,000,000 open connections |
| p95 latency | 250 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Connected users | 95% or more in every second |
| Budget | $2,000 per month |

## The traffic

There are three request types:

- **Users with the app open**. 10,000,000 users hold an open WebSocket connection, through a load balancer to a WebSocket gateway. They are all connected from the start. Each user receives a status change about every 200 seconds, so the platform pushes 50,000 messages a second in all. Each open connection holds about 20 KB of the gateway's memory. For a user, latency is the time to deliver a message. A connection attempt that is refused counts as an error, and the app tries again after its reconnect backoff (1 s by default).
- **Open the friend list with its online dots** (90% of the requests, 4,500 rps). The request goes through an optional edge to an App Server, which reads the friends' status from an in-memory store such as Redis.
- **Change my status** (10%, 500 rps). The request goes through an optional edge to an App Server, which writes the new status to the in-memory store and publishes the change. A Worker on the other side of the topic takes it and sends it on to the friends' gateways. Latency is measured until the Worker is done.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak.

One more test is hidden, and you see only its name: **A gateway restarts during a deploy**. Your design has to pass both.
