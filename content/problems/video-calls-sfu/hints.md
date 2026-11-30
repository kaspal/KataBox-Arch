## 1

Divide 6,000 participants by what one media server carries. How many Wowza instances would a transcoding MCU need, and what would they cost? And how long is 7 s of delay in a conversation?

## 2

In a small group call nobody needs a mixed picture: each participant can receive the others' streams as they are. A forwarding server (an SFU) carries far more participants per instance and adds a fraction of a second. Then think about the Regions: when one goes dark, every participant has to fit in the other.

## 3

Put each half in a Region: an AWS ALB reached over a `ws` edge, 2 Go signalling App Servers and an Amazon DynamoDB card, with the two DynamoDB cards joined by a Replicate edge. Wire the clients straight to a LiveKit Media Server in SFU mode in each Region, with 15 instances each: 7,500 streams, enough for everyone in either Region alone.
