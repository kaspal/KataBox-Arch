# Agent Memory Store

## The product

You run the memory layer of a personal AI agent with 20 million users. On every turn, the agent runtime asks your Memory service for three things. It recalls long-term memories: facts the user shared weeks ago ("I'm allergic to peanuts", "my sister lives in Lyon"), found by meaning with a vector search. It loads the session's recent turns, the episode it is in the middle of, by session id. And after the turn it saves the new turn. The agent runtime computes the query's embedding itself, so your service never calls a model.

Users also set up routines ("every weekday at 9:00, plan my day"). A routine is an agent that runs several planning steps, and each step recalls memories.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 requests/s |
| p95 latency | 200 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $2,500 per month |

## The traffic

- **Recall long-term memories** (35%). The request may pass a load balancer, reaches your App Servers, and the App Server searches a Vector Database for the user's 20 nearest memories. The request's key is the user.
- **Load the session's recent turns** (40%). The App Server may first read a cache (cache-aside), and on a miss reads the episode from a data store by session id. There are about 5 million active sessions, some much busier than others (a Zipf popularity of 0.9); an episode is about 8 KB.
- **Save a turn** (25%). The App Server writes the turn (about 4 KB) to the store that holds the episodes, then, if the design has a cache, writes it there too, so the next load sees it.

There are about 800 million long-term memories in all (40 per user): set "Vectors (millions)" on your Vector Database cards to 800. In the simulator, a search's time grows with the logarithm of the vectors each shard holds, and a little with the number of shards whose answers it merges: over 800 million vectors it takes about 30 ms on one shard, and about 29.5 ms split over 4. Each shard runs 16 searches at a time, and a given user's memories are all on one shard. An App Server keeps its slot for as long as its calls take.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **At 9:00, scheduled routines plan for every user**. Your design has to pass both.
