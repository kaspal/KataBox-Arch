## 1

A caller that has an answer cached doesn't need the registry, and doesn't hear about changes either. What does the TTL decide when the registry is down, and what does it decide when the instance behind the answer is dead?

## 2

Each failure pushes the TTL the other way. During a registry outage, callers whose answer expires can't look Pricing up again, so a TTL much shorter than the outage fails almost everyone. After an instance dies, callers keep calling it until their answer expires, so a TTL of several minutes keeps failing for minutes. Look for a TTL between the two: longer than the 20 s outage, and short enough to move everyone well within a minute.

## 3

Use a Route 53 DNS card as the registry, with Routing set to Failover and a TTL of 30 s. Wire it first to the main Go App Server in us-east, then to the standby in us-west; both write to the Price DB (PostgreSQL) in us-east. Give the standby 4 instances: each of its quotes holds a slot for about 150 ms.
