# Editorial

## Where the load goes

Time here is scaled down: one simulated second stands for one real minute, so a build of about 5 s is a real build of about 5 minutes, and the 30 s limit is the 30-minute deadline.

Count runner slots. A build holds one for about 6 s on average (the median is 5 s, and the slow tail pulls the average up). On a normal afternoon 5 builds arrive every second, so about 30 builds are running at any moment: 8 runners of 4 slots would be full, 12 are comfortable.

At 10 a.m. five times as many builds arrive, for two hours (120 s). That is about 150 builds running at once, 38 runners' worth. Half of them are main-branch builds: about 75 slots, 19 runners, just for the builds somebody is waiting on to ship. The other 75 slots are pull requests that nobody is blocked on.

So the morning asks two questions. How does the pool get from 12 runners to about 20 and back, without paying for 20 all day? And when even 20 runners can't build everything at once, which builds wait?

## The reference design

The Git host's webhooks reach a CI API of 2 Go App Servers, which publish each build to a RabbitMQ Queue with "Live before bulk (priority)" on. The runners are one Celery Worker card, Build runners: 12 instances to start, "Concurrency per instance" 4 as the statement asks, and a service time of 5,000 ms, the length of a build. They sit in an AWS Auto Scaling group with a minimum of 8, a maximum of 20, the default target of 60% busy, and a scale delay of 5 s, the 5 minutes a new runner takes to boot.

On "A normal afternoon" the group settles around 15 runners, about 50% busy, and the design costs about $1,272 per month: $1,062 for the runners on average, $140 for the CI API and $70 for RabbitMQ. The p95 is about 10.7 s, which is just the slow tail of the builds themselves: nothing waits.

At 10 a.m. the group sees its runners busy and adds more, up to 20, then gives them back when the morning is over. Averaged over the ten-hour test, the runners cost $1,307, and the design about $1,517, 84% of the budget. The runners are about 69% busy. The p95 is about 10.9 s: main-branch builds are barely slower than in the afternoon.

That is priority at work. 20 runners have 80 slots, and the main-branch builds need about 75 of them during the morning. Every main-branch build goes ahead of every queued pull request, so it waits only for the next free slot. Pull requests take what is left, and they are the ones that wait: if you measure them to completion too, their p95 that morning is over a minute, more than an hour in real time. That is the trade-off this budget makes, and the statement allows it. The build that blocks a release goes first; the build that one developer is curious about goes when there is room.

The minimum of 8 lets the pool shrink below the 12 it starts with when builds are quiet, and the maximum of 20 is what keeps the morning inside the budget. With a maximum of 14 the main-branch builds alone don't fit, and the p95 that morning is about 35.2 s.

There is no cost challenge for this problem: the search found no passing design under 80% of the reference's cost.

## Why the first try breaks

A common first try is the same API and queue with a fixed pool sized for the afternoon: 12 runners, no autoscaling, and a plain first-in, first-out queue. It costs about $1,050 and passes "A normal afternoon" with the same p95 of about 10.7 s, its runners about 60% busy.

At 10 a.m. its 48 slots face about 150 builds' worth of work. The queue grows for the whole two hours, and every new main-branch build joins the back of it, behind every pull request already waiting. The runners are about 96% busy over the test, and the p95 is about 240 s: main-branch builds finish about four hours after the merge, eight times the deadline. Nothing is lost or fails. The builds are just late, and nobody can ship until they finish.

Each half of the fix alone is not enough:
- Priority with the fixed 12 runners still fails, with a p95 of about 57.8 s: the main-branch builds alone need more slots than 12 runners have.
- The reference's Auto Scaling group without priority fails too, with a p95 of over a minute: 20 runners can't build every pull request as well, and main-branch builds wait behind them. Without priority, the group needs a maximum of about 32 runners to pass, and the morning then costs about $1,841, over the budget.

A fixed pool of 16 runners with priority does pass, with a p95 of about 19.4 s in the morning and $1,330 a month. It pays for 16 runners every hour, though, including the quiet ones; the Auto Scaling group pays for what each hour needs, and over a real day with nights and weekends, most hours are quiet.

## What the simulator leaves out

Time is scaled, and so are the Auto Scaling group's checks: they happen every 5 simulated seconds, which stands for every 5 minutes. Real CI systems also cache dependencies and build outputs so that a build skips work it did before, cancel a pull request's build when a newer push replaces it, and split a slow test suite across several runners; all of those shrink the morning. Runner machines here bill a flat price per instance-month, averaged over the test; real ones bill by the minute, which makes a pool that shrinks at night even cheaper.

## Things to try

- Turn off "Live before bulk (priority)" in the reference and run the hidden test. Then raise the maximum until it passes, and compare the cost with the budget.
- Lower the maximum to 14 and watch the main-branch builds start to wait.
- Replace the Auto Scaling group with a fixed pool, and find the smallest pool that passes with priority on and with it off.
