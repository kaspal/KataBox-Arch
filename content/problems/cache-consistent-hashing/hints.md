## 1

With hash mod nodes, a key lives on node `hash(key) mod 8`. Work out what happens to that number for most keys when 8 becomes 9. Where do all those reads go on the next request?

## 2

When a node joins or leaves, the keys that land on a different node miss once each and go to the database. With hash mod nodes that is about 8 keys in 9; with a hash ring, only the keys of the node's own slice, about 1 in 9. Size the database for the ring's share, not for a full flush.

## 3

Set the Redis Cache's key placement to consistent hashing (ring), with 16 GB of memory and a TTL of 3,600 s, behind 6 Go App Servers and an AWS ALB. Behind the cache, a PostgreSQL primary with one replica (Replicate edge) takes the misses and the updates; the replica carries reads while a returning node moves keys a second time.
