# Social Graph (Follows)

## The product
You run the follow graph for a social app with 50 million members. Members follow each other, and every profile shows how many followers that person has. A few members are famous and are followed by millions; most have a few hundred followers.

The app also suggests "people you may know": accounts followed by the people you follow, that you don't follow yet. That is a friends-of-friends question. A member follows about 60 accounts, so answering it means looking at about 60 + 60 × 60 = 3,660 follow relationships. Suggestions must include follows made a moment ago, so they are worked out when the member asks, not stored in advance.

The team measured that question in both kinds of store:
- In an SQL database, it is a self-join on the follows table. It reads the rows and index entries of all 3,660 follows, about 384 KB, so the database takes about 7 times as long as for a one-row read.
- A graph database stores each member's follows next to the member and walks them directly. It visits the same 3,660 relationships, at the rate set by the card's relationships per millisecond.

## What you must meet
| Goal | Target |
| --- | --- |
| Peak traffic | 12,000 requests/s |
| Reads | 93% of requests |
| p95 latency | 150 ms or less |
| Availability | 99.9% or more |
| Errors | 0.5% or less |
| Budget | $1,400 per month |

## The traffic
Members' requests reach your App Servers, through an edge if you want one. Members, their profiles and their follows live in one data store of your choice: an SQL database or a graph database.
- **View a profile** (85%). An App Server may look in a cache, then reads the profile and its follower count from the store. Profiles are small, about 2 KB, and famous members get most of the views (a Zipf popularity of 1.1).
- **People you may know** (8%). An App Server asks the store for friends of friends, as described above. Every member asks for their own suggestions, so these requests are spread over far more members than the profile views (a Zipf popularity of 0.8).
- **Follow someone** (7%). An App Server writes the follow to the store, and may then write the followed member's new profile and count to a cache.

## The tests
One test is visible. You can run it as often as you like:
- **A normal evening**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **Suggestions move to the home screen** and **A celebrity joins**. Your design has to pass all three.
