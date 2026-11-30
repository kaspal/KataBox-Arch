## 1

When the doors open, three times as many fans scan at once. Count what each fan costs the database: a read for the check, then a read and a write for the admit. And think about what happens when two copies of one barcode reach two turnstiles in the same moment.

## 2

Tonight's valid tickets are known before the doors open, and they hardly change, so the checks can come from memory instead of the database. But each ticket is scanned only once: a cache that keeps a ticket for a few minutes after a miss never gets a second lookup of it. It has to hold every ticket for the whole night. The admit is the one step that must be exact: a write that only marks the ticket used if it isn't used yet lets one copy in and refuses the others.

## 3

Put an AWS ALB in front of 4 Go App Servers. Add a Redis Cache with room for all 3 million tickets (4 GB) and a TTL of 12 hours (43,200 s). On the PostgreSQL card, turn on "Conditional writes (check and set in one step)".
