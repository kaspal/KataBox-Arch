## 1

A replica in another Region keeps the bank running when the primary's Region dies. But at the moment of the failure, is everything the primary confirmed already on that replica? And when the primary's Region is only cut off, still running, who decides which side keeps the ledger?

## 2

A posting is safe only once another Region has it, so make the primary wait for a replica before it confirms. With three Regions and a majority (a quorum), any one Region can go and the other two still confirm postings. For a split, the side that keeps writing has to prove it is the majority: take a lock from a Coordination Service with a member in each Region, and let the database promote a replica on the majority side. A write sent across the cut waits until someone gives up, so give up quickly.

## 3

Three Regions behind Route 53, each with an AWS ALB, a Go App Server of 4 instances with a Call timeout of 1,000 ms, an etcd Coordination Service of 1 instance (Replicate edges join the three) and a PostgreSQL member (the primary in one Region, with Replicate edges to the other two). On all three PostgreSQL cards set "Commit waits for" to "A majority (quorum)", "Failover time" to 5 s and "Failover in a split" to "Automatic (risks split-brain)", and turn on "Fencing tokens".
