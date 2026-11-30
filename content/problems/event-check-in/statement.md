# Event Check-In

## The product

You run the check-in service of a ticketing company. Tonight, concerts, games and shows across the country let their fans in, and every gate has scanners that talk to your service. When a fan holds up a ticket, the scanner checks the barcode, shows a green light and the fan's section, and the turnstile then admits the fan and marks the ticket as used. Some barcodes are copies: a screenshot shared in a group chat, or a ticket resold twice. A copied ticket may get one person in, never two. And when a stadium opens its doors, the scans arrive all at once.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 4,000 requests/s |
| p95 latency | 100 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $850 per month |

## The traffic

The gate scanners reach your App Servers, through an edge if you want one. Every fan makes two requests, one of each type.

- **Check a scanned ticket** (50%). An App Server looks the barcode up, through a cache if you add one, in the data store. 3 million tickets are valid tonight, and a ticket's record is about 1 KB. The tickets were sold days ago, and each one is scanned about once, so no ticket is much more popular than another.
- **Admit at the turnstile** (50%). An App Server reads the ticket from the data store, then writes it as used. 5% of the admits are for one of 200 copied barcodes, with several copies of each at the gates. If two copies both read "not used" before either writes, both fans get in. The simulator counts that as a conflict.

## The tests

One test is visible. You can run it as often as you like:

- **A busy Saturday night**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The stadium opens its doors**. Your design has to pass both.
