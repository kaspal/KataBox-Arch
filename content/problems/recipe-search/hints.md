## 1

How many SQL connections are busy at once if every search that misses the cache spends 200 ms on the database? Now imagine three times the searches, all for things nobody searched an hour ago, so the cache has none of them.

## 2

A `LIKE '%word%'` search does the same full read every time; more database cards only split that work, at $260 each. A Search Index has done the reading in advance: each search costs it a tenth of the time. And one Search Index card is one node, so plan for a second one.

## 3

Put an AWS ALB in front of 2 Go App Servers. Read results cache-aside from a Redis Cache, and on a miss search an Elasticsearch Search Index card joined by a Replicate edge to a second Elasticsearch card, all at their defaults.
