## 1

Two things happen when a big tour goes on sale. Far more fans look at the seat map, and every view is a 64 KB read from one database. And many fans click the same few seats in the same second. Where does each of those land, and what decides who gets the seat?

## 2

A hold that reads "free" and then writes "mine" leaves a gap in which another fan can do the same. The store has to do the check and the write in one step, so that only the first write wins: in Redis, that is a set-if-not-exists with an expiry. The seat map is a read that may be a second old, so it doesn't have to load the primary alone: a copy of the database can share it.

## 3

Put an AWS ALB in front of 6 Go App Servers. Keep holds in a Redis Cache with a TTL of 600 s and "Conditional writes (check and set in one step)" on. Use PostgreSQL wired with Replicate to a second PostgreSQL card as a read replica.
