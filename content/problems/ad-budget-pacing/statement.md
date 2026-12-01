# Ad Budget Pacing

## The product

You run the ad servers of an advertising platform. Advertisers set a daily budget for each campaign, and they expect it to be spent evenly through the day: not gone by 10 a.m., and never more than they agreed to. Ad exchanges send your ad servers requests all day. Before bidding for a campaign, an ad server checks how much of its budget is left. When it wins and the ad is shown, the impression's price must be taken off that budget.

There are 20,000 live campaigns, and a few large ones get most of the traffic. When a big brand launches, one campaign can take nearly half of it.

The budget can lag behind the spending a little: a second or two of lag means a few cents of overspend. A lag of a minute means real money. Some impressions are shown inside mobile apps, and phones report them late, sometimes by many seconds. Those must still count against the budget.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 20,000 requests/s |
| p95 latency | 50 ms or less |
| p99 latency | 5 s or less |
| Late spend | 1% or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $1,100 per month |
| Lost messages | None |

Budget checks are 96% of the requests, so the p95 is in practice how fast a check is answered. Spend records are measured until the spend is counted in the remaining budget; they are the slowest 4%, so the p99 is in practice how far the budget runs behind. Late spend is the share of windowed spend records that arrive after their window is closed for good, and are left out of the budget.

## The traffic

The ad exchanges reach your ad servers, App Servers, through a load balancer.

- **Check a campaign's budget before bidding** (96%). The ad server reads the campaign's remaining budget, from a cache or a database.
- **Record a won impression's price** (3.6%). The ad server either takes the price off the budget in the database itself, or publishes the spend to a broker for a Stream Processor, which adds up spend by campaign and writes the remaining budget to the store the checks read. The time each impression happened is usually 200 ms before it reaches you, and up to 1.5 s at p99.
- **Record an in-app impression reported late** (0.4%). The same, but the phone reports it late: about 3 s after it happened at the median, and 20 s at p99.

The campaigns' popularity follows a Zipf curve of 1.0 on a normal hour. In SQL, a campaign's row always lives on the same shard.

## The tests

One test is visible. You can run it as often as you like:

- **A normal hour**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A big brand launches at prime time** and **Phones come back online**. Your design has to pass all three.
