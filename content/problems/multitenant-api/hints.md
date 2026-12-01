## 1

Everyone shares the same servers. What stops one tenant from using all of them, and what stops one slow feature from doing the same?

## 2

Two separate guards. A limit counted per API key lets each tenant use its plan and no more, so a runaway client gets 429s instead of everyone's capacity. Inside the App Server, give each dependency its own share of the slots, so requests waiting on a slow report engine can't hold the slots the database calls need.

## 3

Put a Rate Limiter between the Load Balancer and the App Server with limit_rps 50 and burst 100, the plan's numbers: its buckets are per API key. On the App Server, turn on the bulkhead. With two dependencies, the database and the report engine, each gets half of the slots, and an export that finds its half full fails at once instead of taking a slot from everyone else. Three Node.js instances are enough.
