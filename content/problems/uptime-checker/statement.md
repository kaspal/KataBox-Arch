# Uptime Checker

## The product

You run an uptime monitoring service. Customers give you the address of their website, and you check it once a minute: you send it a request and record whether it answered, and how fast. When a site stops answering, the customer gets an alert. 60,000 sites are checked every minute.

A check is tiny: one request to someone else's server and one line in a results database. But the sites you check are exactly the ones that break. On a normal day most of them answer in a fraction of a second. On a bad day a whole hosting company goes dark, and its sites don't refuse the connection; they just never answer.

A site that hasn't answered within 2 seconds counts as down for that check. Waiting longer tells the customer nothing new. What must not happen is that one dead host delays the checks of every other customer: an alert that arrives ten minutes late is the product failing.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 checks/s |
| p95 check time | 5,000 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $1,100 per month |
| Lost checks | None |

Check time is measured from the moment a check is due until its result is stored.

## The traffic

- **Check a customer's site** (95%). A Scheduler (the check clock) publishes each due check to a broker. A Worker takes it, spends about 5 ms preparing the request, calls the site, and writes the result to a Time-Series Database. The call to the site is optional: if it fails, or the Worker stops waiting for it, the check is recorded as "down", and that is not an error.
- **Check a site on the shared host** (5%). The same check, for the sites of customers who all use one big hosting company.

The sites answer in about 150 ms at the median, with a slow tail that reaches 1,200 ms at p99. The sites on the shared host answer the same way, until the host has a problem. A Worker keeps its slot for the whole call, unless it gives up on the call first.

## The tests

Two tests are visible. You can run them as often as you like:

- **A normal minute**: the traffic above, at peak.
- **The shared host refuses connections**: for 30 seconds, the shared host refuses every connection, so each call to it fails after about a second.

One more test is hidden, and you see only its name: **The shared host stops answering**. Your design has to pass all three.
