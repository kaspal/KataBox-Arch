# Collaborative Whiteboard

## The product

You run an online whiteboard for teams. People open a board in the browser and draw on it together: sticky notes, arrows, freehand strokes. Everyone on a board sees everyone else's cursor move and every stroke appear as it is drawn. The browser batches its own cursor moves and strokes and sends about one update a second, and the platform passes each update on to every other person on the same board.

At peak, 60,000 people have a board open. A board has 4 people on it on a typical day. When an update arrives late, cursors jump and strokes appear in bursts, and drawing together stops working.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 3,000 requests/s and 60,000 open connections |
| p95 latency | 150 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $2,800 per month |

## The traffic

There are three request types:

- **People with a board open**. 60,000 browsers hold a WebSocket connection, through a load balancer to a WebSocket Gateway. Each receives the updates of the other people on its board: with 4 people on a board, 3 updates a second, so the gateways send 180,000 messages a second in all. For a person, latency is the time to deliver an update.
- **Draw a stroke** (80% of the requests, 2,400 a second). Over the WebSocket, through the load balancer, to the Board service, an App Server. It saves the stroke in a database and publishes it on a broker; a relay service on the other side passes it on toward the board's gateways. Its latency is measured until the relay has it. There are 200,000 boards.
- **Open a board** (20%, 600 a second). Over the WebSocket to the Board service, which reads the board from the database. Some boards are opened far more often than others (Zipf 0.8).

A Socket.IO gateway instance holds up to 100,000 connections and sends up to 50,000 messages a second.

## The tests

One test is visible. You can run it as often as you like:

- **A normal workday**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Workshop day: boards fill up**. Your design has to pass both.
