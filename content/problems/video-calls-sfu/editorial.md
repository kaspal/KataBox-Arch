# Editorial

## Where the load goes

Signalling is small: 100 requests a second, each a short write of a room's state. The media is the problem. 6,000 people in calls each hold a stream on a media server for as long as the call lasts, and every one of them has to fit somewhere.

How much one server carries depends on what it does with the video. An MCU decodes every participant's video and encodes a new picture, which is heavy work: a Wowza instance carries 8 streams for $250 a month. Carrying 6,000 that way takes 750 instances, about $187,500 a month. An SFU only forwards packets: a LiveKit instance carries 500 for $70. Carrying 6,000 takes 12 instances, $840 a month. The delay differs as much as the cost: about 0.2 s glass to glass through an SFU, about 7 s through a transcoding server.

The second question is where the servers are. The participants spread over every media server they can reach. When a Region goes dark, everyone on its servers reconnects to the other Region's, so each Region must be able to carry all 6,000 alone.

## The reference design

The design has two Regions, us-east and eu-west, built the same way. In each one, an AWS ALB reached over a `ws` edge sends signalling to 2 Go App Servers, which write the room's state to an Amazon DynamoDB card. The DynamoDB card in us-east is the primary, joined by a Replicate edge to the one in eu-west. The clients are wired straight to a LiveKit Media Server in SFU mode in each Region, with 15 instances each.

It costs about $2,596 per month: $2,100 for the two LiveKit cards, $280 for the signalling App Servers, $166 for DynamoDB and $50 for the two ALBs.

On "A normal working afternoon" the participants split over the two Regions, about 3,000 on each card's 7,500 streams. The p95 is about 200 ms, the SFU's forwarding delay, with no errors, and every participant is connected.

"A media server card restarts during a deploy" kills the us-east LiveKit card for 30 s. Its participants reconnect to eu-west, which has room for all of them; at least 99.9% of the participants stay connected in every second, and nothing fails.

"The Region with the call database goes dark" loses us-east from 30 s to the end. Its participants reconnect to eu-west, again with at least 99.9% connected in every second. Signalling fails for a few seconds, until health checks stop sending it to the dark Region and DynamoDB promotes the eu-west replica: about 3.5% of the requests fail, under the 10% the test allows. "The other Region goes dark" loses eu-west instead. The primary keeps running, so only the signalling sent to eu-west before health checks notice fails: about 0.68% of the requests.

Props changed from their defaults:
- **LiveKit instances 15** in each Region (default 2). Either Region must carry all 6,000 participants: 12 instances is the least that fits, with no room for a burst of joiners or a slow reconnect. 15 carry 7,500, so a Region that takes over is 80% full.
- **Mode SFU** is LiveKit's default; it is the choice the problem is about.

For the cost challenge, a proof design costs about $2,036, 78% of the reference: 12 LiveKit instances and 1 signalling App Server in each Region. It passes because the tests never put more than 6,000 participants on one Region, and reconnection is instant in the simulator; with no headroom at all, a few extra joiners during a takeover would be refused.

## Why the first try breaks

A common first try mixes every call on a server, as an MCU does: an AWS ALB and 2 Go signalling App Servers on one DynamoDB card, and the clients wired to a Wowza Media Server in transcode mode with 10 instances. That is $2,500 of media servers out of a $2,831 total, close to the budget, and it carries 80 streams.

On "A normal working afternoon" only 80 of the 6,000 participants get a stream. The others are refused, retry every second and are refused again: about 98.3% of the requests fail. The 80 who are connected see each other about 6.9 s late at p95: three 2 s segments plus 1 s of transcoding. Both hidden tests fail the same way, with about 99.6% errors. The fix isn't more Wowza instances: carrying everyone would take 750 of them, more than 50 times the budget.

Two half-fixes are worth knowing:
- LiveKit in transcode mode with 0.5 s segments, in one place, carries everyone and stays cheap here, but the delay is about 2.5 s at p95. The normal test fails on latency.
- LiveKit in SFU mode with 15 instances, with no Regions, passes the visible tests but loses everything with its Region: about 99.5% errors when the database's Region goes dark. Two Regions with 8 instances each pass the normal afternoon but can't carry everyone in one Region: about 93.7% errors in the same test.

The point is this: for small group calls, forward the streams; don't mix them. An SFU carries about sixty times as many participants per instance as a transcoding server, at a fifth of a second of delay instead of seconds. Then size it for the day a Region is lost: each Region must carry every call.

## What the simulator leaves out

A participant here is one stream. A real SFU forwards each participant's video to every other one in the call, so its work grows with the square of the call size, and it uses simulcast to send each viewer a quality that fits; a real MCU sends each participant one mixed stream. Network paths aren't simulated: media servers in the other Region carry a participant as well as the near one, with no extra delay, and real clients pick the nearest server. WebRTC runs over UDP, through TURN servers when a firewall needs it; none of that is modelled, and neither is bandwidth (the card's Bandwidth setting is a note). Reconnecting is instant once a server has room; real clients take a second or two to renegotiate.

## Things to try

- Lower each LiveKit card to 8 instances and run "A media server card restarts during a deploy".
- Switch the reference's media servers to transcode mode and run the normal test. Compare the p95.
- Remove the eu-west Region's media server and look at the cost the us-east one would need to carry everyone with headroom.
