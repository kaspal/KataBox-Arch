# Multi-Tenant SaaS API

## The product

You run the public API of a business software product. About 300 companies pay for it, and each one connects its own systems with an API key: their apps read and update records all day, and now and then someone asks for a report export. All tenants share the same servers and the same database. That keeps the product cheap to run, but it also means one tenant can hurt the others.

Every plan allows up to 50 calls a second per tenant, with bursts of up to 100. A tenant that goes over its plan may get an HTTP 429 (too many requests): that is in the contract, and it doesn't count as an error. Any other failure does, and a tenant who stays inside its plan expects every call to work.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 2,000 requests/s |
| Tenants | 300 |
| Plan limit per tenant | 50 calls/s, bursts of 100 |
| p95 latency | 150 ms or less |
| Availability | 99.9% or more |
| Budget | $900 per month |

## The traffic

- **A tenant's API call** (96%). It passes edge components, such as a Load Balancer, and reaches the API, an App Server, which reads or writes the tenant's records in the database. The calls are spread over the 300 tenants' API keys.
- **A tenant's report export** (3%). The API asks the report engine, a separate service, to build the file, then records the export in the database. The engine takes about 400 ms per export. An export that can't be built fails, and counts as an error. While the engine is in trouble, some exports may fail; the rest of the API may not.
- **Calls from one tenant's sync script** (1%). One large tenant runs a script that syncs its records. On a normal day it stays well inside its plan.

The App Server keeps a request's slot while it waits for the database or the report engine.

## The tests

One test is visible. You can run it as often as you like:

- **Normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **One tenant's sync script runs wild** and **The report engine slows down**. Your design has to pass all three. Errors must stay under 0.1%, apart from exports that fail while the report engine is in trouble.
