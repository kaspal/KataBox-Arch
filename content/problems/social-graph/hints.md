## 1
Two very different questions hit the same store: "show me this profile" and "who do the people I follow follow?". What does each cost, and which store answers the second one by walking instead of joining?

## 2
A friends-of-friends query in SQL reads every follow row along the way, so it takes far longer than a profile read, and a busier suggestions page multiplies that. A graph database keeps each member's follows next to the member and walks them. Profile views are the bulk of the traffic and lean on a few famous members: keep profiles and their follower counts in an in-memory cache, and write the new count into it when someone follows.

## 3
Put an AWS ALB in front of 8 Go App Servers, a Redis Cache for profiles (cache-aside, with follows written through) and a Neo4j Graph Database with 2 instances as the only store.
