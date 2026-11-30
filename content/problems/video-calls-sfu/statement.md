# Video Calls (SFU)

## The product

You run a video meeting service for companies on two continents. Most meetings are small group calls: a stand-up, a design review, an interview panel, three to ten people with their cameras on. At the busiest hour of the afternoon about 6,000 people are in calls at once, in about 1,500 rooms.

A call has two parts. **Signalling** is the small stuff: joining a room, muting, sharing the screen. It goes over a WebSocket to a signalling service, which records the room's state in a database. **Media** is the video itself, which flows between the participants through media servers. People notice a delay of half a second in a conversation; they leave a call that freezes or drops them.

You run in two Regions. The database's primary is in one of them, with a replica in the other.

## What you must meet

| Goal | Target |
| --- | --- |
| Signalling | 100 requests/s at peak |
| p95 latency | 400 ms or less, glass to glass for video |
| Participants connected | 98% or more in every second |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $3,500 per month |

## The traffic

- **Join a call, mute, or share the screen** (100 a second). The client sends it over a WebSocket (a `ws` edge) to a load balancer, which passes it to your signalling App Servers. They write the room's state to the database. There are about 1,500 active rooms.
- **Participants sending and receiving video** (6,000 people in calls). Each participant holds one stream on a media server the client reaches directly. The participants spread over the media servers they can reach, by the room each server has. A participant who can't get a stream counts as not connected, and tries again a second later. If a media server dies, its participants reconnect to the others that have room. Each participant receives about one video update a second, and its delay is measured glass to glass.

A Media Server card works in one of two modes:
- **SFU** (selective forwarding unit): it forwards each participant's video to the others without re-encoding it. Glass to glass takes about 0.2 s.
- **Transcode**: it decodes the video and encodes it again, as an MCU does when it mixes a call into one picture, or a live encoder does. In the simulator that costs three segments plus 1 s of delay: about 7 s with the default 2 s segments.

Keep **Streams per instance** at its flavour's default: it is how many participants one server of that product carries. An SFU instance (LiveKit, mediasoup) carries 500 at $70 a month. A transcoding instance (Wowza at $250 a month, AWS Elemental MediaLive at $2,190) carries 8.

There are no outside services in this problem.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal working afternoon**: the traffic above, at peak.
- **A media server card restarts during a deploy**: the first Media Server card in the design dies 20 s in and comes back 30 s later.

Two more tests are hidden, and you see only their names: **The Region with the call database goes dark** and **The other Region goes dark**. In each of them, errors up to 10% are allowed, and availability down to 92%, while the design notices the lost Region. Your design has to pass all four.
