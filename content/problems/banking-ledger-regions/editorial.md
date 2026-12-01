# Editorial

## Where the load goes

At 2,000 requests a second, 1,400 are balance reads and 600 are postings. Capacity is not the hard part: each PostgreSQL member is under 10% busy. The hard part is what a confirmed posting depends on.

With asynchronous replication, the primary confirms a posting as soon as it is on its own disk and sends it to the replicas about 50 ms later. At 600 postings a second, about 30 confirmed postings are always in that gap. If the primary's Region dies, they die with it. Failover brings the bank back, but it doesn't bring those postings back.

The cure has a price, and it is latency. A commit that waits for another Region waits a round trip across Regions, about 140 ms. Postings from the two Regions without the primary also cross to it and back. That is why the NFR allows a p95 of 800 ms.

## The reference design

Route 53 spreads the bank's apps and branches over three Regions: us-east, us-central and us-west. Each Region has an AWS ALB, a Go Ledger API of 4 instances, an etcd member of 1 instance, and a PostgreSQL member. The primary is in us-east, wired with Replicate edges to the members in the other two; the three etcd cards are joined by Replicate edges into one cluster. This costs about $1,926 per month: $840 for the App Servers, $780 for PostgreSQL, $210 for etcd, $75 for the ALBs and $21 for DNS.

Each change from the defaults has a reason:
- **"Commit waits for" is "A majority (quorum)".** A posting is confirmed only once two of the three members have it. When a whole Region goes, the other two still hold every confirmed posting, and they are still a majority, so they keep confirming new ones. With only two Regions, the promoted member has no one left to confirm its commits: every posting stalls after the failover, and "The primary's Region goes dark" fails with about 24.6% errors.
- **"Failover time" is 5 s.** A quorum commit loses nothing at failover, so there is no reason to wait PostgreSQL's default 30 s before promoting. With 30 s, "The primary's Region goes dark" still passes with about 8.1% errors, but the split test fails with about 13.4%.
- **"Failover in a split" is "Automatic (risks split-brain)", with an etcd lock.** When the primary's Region is cut off but still running, the default waits for the primary to die, which it never does: no posting succeeds for 30 seconds, and the split test fails with about 13.4% errors. Automatic failover promotes a replica on the other side; the postings there carry a lock from etcd, which only a side holding two of its three members can get, so the new primary is the majority's. Without the lock, the same design fails with about 13,477 conflicts: postings accepted by a primary nobody elected.
- **"Fencing tokens" are on.** The database checks that a write comes from a current lock holder, not one whose side lost the majority after it was granted. In these tests it never has to refuse one: the quorum commit already stops the cut-off primary from confirming anything, and turning fencing off gives the same numbers. It costs nothing, and it is the guard for the case the tests don't cover.
- **The Ledger API has 4 instances and a "Call timeout" of 1,000 ms.** A posting from another Region holds its App Server slot for its whole round trip, so those Regions' App Servers are about 36% busy on a normal day. During a split, a write sent toward the cut-off primary gets no answer; without the call timeout it holds the slot until the client gives up after 5 s, the App Servers fill up, and the split test fails on its p95 (about 1.1 s, with about 6% errors).

On "A normal business day" the p95 is about 443 ms, with no errors. "The primary's Region goes dark" kills us-east at 30 seconds, for good, in a 120-second run. Postings fail until health checks notice and the 5 s failover promotes a replica: about 1.7% errors, a p95 of about 443 ms, and nothing lost. "The primary's Region is cut off for 30 s" splits us-east from 20 seconds to 50: about 3.0% errors, a p95 of about 596 ms, and no conflicts.

For the cost challenge, a proof design comes in at 59% of the reference's cost, under the 60% target. It keeps the three quorum members, on Aurora PostgreSQL, but runs no App Servers in us-east: that Region holds only the primary, and the bank's traffic enters through us-central (2 instances) and us-west (3). With no writers on the primary's side, a split there has no one to stop, so it gets by with an unjoined etcd card in each of the two other Regions. It is a trade: a whole Region of compute is gone, and the lock no longer stands for a majority of anything.

## Why the first try breaks

A common first try is the multi-Region design of "Survive a Region Outage": the same three Regions behind Route 53, each with an ALB, a Go Ledger API of 3 instances and a PostgreSQL member, with asynchronous replicas and every database prop at its default. It costs about $1,506 per month, and on a normal day it is faster than the reference: a p95 of about 161 ms, because no commit waits for another Region.

"The primary's Region goes dark" breaks it on the one thing a bank can't accept. The replica in us-central is promoted after 30 seconds and the bank is back, with about 8.1% errors, inside the test's 10%. But about 28 postings that us-east had confirmed were still on their way to the replicas when it died. They are lost: customers were told "done", and the new primary has no record of them.

The split breaks it too: the primary is alive but out of reach, nothing is promoted, and no posting succeeds for 30 seconds. About 10.6% of requests fail.

The point is this: a replica in another Region makes the bank available after a disaster, not durable through it. Durability needs the commit to wait for another Region, and surviving any one Region needs three of them and a majority. Deciding who may write during a split needs a majority too, through a quorum lock, so that the cut-off side can't keep a ledger of its own.

## What the simulator leaves out

The simulator counts the lost postings at failover; a real bank finds them only when it reconciles. It doesn't move a primary back after a failure, and the old primary's Region rejoining and catching up isn't simulated. Real quorum databases (Spanner, CockroachDB, or PostgreSQL with synchronous standbys) differ in how they elect a new primary; here etcd plays that part. Data sent between Regions isn't billed. Sagas and holds across accounts, and the bookkeeping of the postings themselves, are not part of the model.

## Things to try

- Set "Commit waits for" back to "None" on the three PostgreSQL cards and run "The primary's Region goes dark". Count the lost postings.
- Delete us-west and run the same test: the surviving member has no one left to confirm its commits.
- Remove the etcd cards from the reference and run the split test. Count the conflicts.
