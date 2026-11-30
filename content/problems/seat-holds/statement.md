# Ticket Seat Holds

## The product

You run the ticketing backend for concerts. A fan opens an event, looks at the seat map, and clicks a seat. The seat is then held for that fan for 10 minutes while they pay. If they pay in time, the seat is theirs; if not, the hold runs out and the seat goes back on sale. A hold is temporary by nature, so it lives only in an in-memory store with an expiry, never in the database. Two fans must never hold the same seat at once: the one who pays second would be charged for a seat that is already sold. The seat map may be a second or two behind; the hold is what decides.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 4,000 requests/s |
| p95 latency | 150 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $1,500 per month |

## The traffic

Fans' requests reach your App Servers, through an edge if you want one.

- **Show the seat map** (70%). An App Server reads a section's seat map from the SQL database. Reads can go to any member of the database cluster. A seat map is about 64 KB, and there are 2,000 sections across the events on sale; the big events get most of the views.
- **Hold a seat** (25%). An App Server reads the seat's hold from the in-memory cache, then writes the hold there. There are 50,000 seats on sale. 30% of the holds are for one of 20 front-row seats that everyone wants. If two holds both read "free" before either writes, both fans are told the seat is theirs. The simulator counts that as a conflict.
- **Buy a held seat** (5%). An App Server checks the hold in the cache, then writes the order to the SQL database's primary.

## The tests

One test is visible. You can run it as often as you like:

- **A normal on-sale hour**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A stadium tour goes on sale** and **Everyone clicks the front row**. Your design has to pass all three.
