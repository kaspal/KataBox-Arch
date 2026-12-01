# CI Build Farm

## The product

You run the build farm for a company of a few hundred engineers. Every push to a pull request starts a build, and every merge to the main branch starts another one. Each build compiles the code and runs the tests on a runner machine, and a runner works on a build until it is done.

Two kinds of build matter differently. A main-branch build is what gets deployed: until it finishes, nobody can ship, and a broken main has to be found fast. It must be done within 30 minutes of the merge. A pull-request build only tells one developer whether their change is green; they would like it soon, but nothing waits on it.

The load is not flat. In the afternoon builds arrive at a steady pace. At 10 a.m. everyone has had their coffee and pushes the work from the evening before, and for about two hours five times as many builds arrive.

**Scaled time.** Real builds take minutes, and the simulator runs for minutes, so time is scaled down: **one simulated second stands for one real minute**. A build of about 5 s here is a real build of about 5 minutes, the 30 s limit is the 30-minute deadline, and a test of 600 s is a ten-hour working day.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic (a normal afternoon) | 5 builds/s (2.5 main, 2.5 pull request) |
| p95 latency (main: from merge to build done; pull request: until the build is queued) | 30 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $1,800 per month |
| Lost builds | None |

## The traffic

- **Build a merge to main** (50%). Your Git host sends a webhook to your CI API, which puts the build on a broker. A runner takes it and builds it. The time measured is from the merge until the build is done.
- **Build a pull request** (50%). The same path. Nobody waits on it: the time measured is only until the build is queued, so the p95 limit is in practice decided by the main-branch builds. Pull-request builds are marked as bulk work, so a Queue with "Live before bulk (priority)" on hands out every main-branch build first.

A build runs for about 5 s at the median, with a slow tail of about 20 s at p99, and keeps its runner slot the whole time. Draw the runners as a Worker card with "Concurrency per instance" 4 (one runner machine runs four builds at a time) and "Service time" 5,000 ms; the simulator does not stop you raising the concurrency, so keep it at 4. A new runner machine takes about 5 minutes to boot and register, so if you autoscale the runners, give the Autoscaling group a scale delay of at least 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal afternoon**: the traffic above, for two hours (120 s).

One more test is hidden, and you see only its name: **10 a.m.: everyone pushes**. Your design has to pass both.
