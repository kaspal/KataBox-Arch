## 1

Every API call needs a key check, and a key changes perhaps once in months. What happens to the database when the number of API calls triples for half a minute?

## 2

Keep recent answers in a Cache, so most checks never reach the database. Then think about how long a cached key may live: every second of TTL is a second in which a revoked key can still be accepted.

## 3

Put a Load Balancer in front of a Go App Server with 8 instances. Have it read a Redis Cache first, with the TTL cut to 2 seconds, and fall back to one PostgreSQL database. A TTL of 30 seconds already lets too many revoked keys through when many keys are revoked at once.
