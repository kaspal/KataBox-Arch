## 1

Count runner slots, not builds. How many builds are running at once on a normal afternoon, and how many at 10 a.m., when five times as many arrive? A pool sized for the afternoon has nowhere to put the difference except the queue.

## 2

Two things, and you need both. The pool has to grow for the morning and shrink again after it, which is what an Autoscaling group is for. And even a grown pool can't build every pull request at once within the budget, so decide who waits: main-branch builds should never sit behind a pile of pull requests.

## 3

Keep the Git host, a Go CI API and a RabbitMQ Queue, and turn on "Live before bulk (priority)" on the Queue. Put the runners (a Celery Worker, 12 instances, concurrency 4, service time 5,000 ms) in an AWS Auto Scaling group with a minimum of 8, a maximum of 20, the default 60% target and a scale delay of 5 s.
