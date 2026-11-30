# API Key Service

## The product

You run the key check behind a public API platform. Every call a customer makes carries an API key, and the platform's gateways ask this service whether the key is valid and which account it belongs to before they do anything else. The answer is on the path of every request, so it has to be fast. When a customer revokes a key, because it leaked or because they rotate it, the old key has to stop working within seconds. A key that still works a few minutes after it was revoked is a security hole.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 15,000 requests/s |
| Reads | 99.9% of requests |
| p95 latency | 40 ms or less |
| Availability | 99.9% or more |
| Budget | $1,200 per month |
| Stale checks | 3% or less |

A check is stale when it answers from a copy of the key that is older than the key's latest revocation or rotation.

## The traffic

Both request types come from the gateways through an edge component, such as a Load Balancer, to an App Server, the Key check API.

- **Check an API key** (99.9%). The App Server may look in a Cache first, and otherwise reads the key from the data store. There are 200,000 active keys of about 1 KB each, and their use follows a Zipf 1.1 curve: a few large customers make most of the calls.
- **Revoke or rotate a key** (0.1%). The App Server writes the change to the database's primary. Revocations are spread over all the keys, only slightly more often on the busy ones.

The App Server keeps its slot while it waits for the Cache and the database, so a slow database holds its slots for longer.

## The tests

One test is visible. You can run it as often as you like:

- **Normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A customer's launch triples traffic** and **A leak: everyone rotates their keys**. Your design has to pass all three.
