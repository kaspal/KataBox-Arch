## 1

If the whole database lives in one Region, what is left when that Region goes dark? And if it has copies elsewhere, did they receive the orders confirmed in the last 50 ms?

## 2

Give every Region a member of the database, so a Region can be lost and reads stay local. Then make each commit wait until another Region has it. Check what happens to commits when the only Region they could wait on is the one that went dark.

## 3

Put Route 53 in front of three Regions, each with an AWS ALB, a Go App Server with 2 instances and a PostgreSQL member: the primary in one, replicas in the other two, wired with Replicate edges. Set `sync` to `quorum` on all three. A commit then waits for one other Region, about 140 ms more, and any one Region can be lost without losing a confirmed order.
