# Polls and Voting

## The product

You run the voting service behind a live TV talent show. During the broadcast, viewers vote in the show's app for the act they liked, and they can open any poll to see its current totals. The rule is simple: one vote per viewer per poll. Some fan clubs don't like that rule. They run scripts that send the same accounts' votes again and again, hoping a few get counted twice. A vote counted twice changes who goes home, so it must never happen. And when the host says "vote now", the whole audience votes in the same few seconds.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 500 rps |
| p95 latency (a vote: until it is recorded) | 3 s or less |
| Availability | 99.9% or more |
| Error rate | 0.5% or less |
| Lost votes | None |
| Budget | $2,400 per month |

## The traffic

Viewers' requests reach your Voting API, an App Server, through an edge if you want one.

- **Cast a vote** (80%). Recording a vote takes two calls to the data store: first a read, "has this viewer already voted in this poll?", then a write that records the vote. The Voting API can make the calls itself, or publish the vote to a queue and let a Worker make them. Latency is measured until the vote is recorded, not until the app answers. There are 5,000,000 viewers. 10% of the votes come from 300 fan-club accounts whose scripts send the same vote over and over. If two copies of one account's vote both read "not voted yet" before either writes, both are recorded. The simulator counts that as a conflict: a double vote.
- **See a poll's totals** (20%). The Voting API reads the poll's totals, through a cache if you add one, from the data store. There are 2,000 polls, and the one on air gets most of the reads.

## The tests

One test is visible. You can run it as often as you like:

- **An evening with the show on air**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The host says "vote now"**. Your design has to pass both.
