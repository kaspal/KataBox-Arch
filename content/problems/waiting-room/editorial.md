# Editorial

## Where the load goes
The day before the sale, 400 buyers a second check out. Each checkout holds one of the database's 100 transaction slots for about 20 ms at the median, so PostgreSQL is about 10% busy. Any design passes that.

"The sale opens" is the real day. Traffic jumps 50 times, to 20,000 buyers a second, for the first 6 seconds: about 120,000 people. With 100 slots at about 20 ms each, the database finishes at most about 5,000 checkouts a second at the median, and fewer in practice, because some transactions take much longer than the median. So for 6 seconds, at least 15,000 buyers a second arrive that the database can't serve that second.

Nothing in the design changes that number. The only choice is what happens to those buyers: do they get an error, or do they wait their turn?

## The reference design
An AWS ALB sends buyers to 2 Go App Servers, the front door. Each one puts the buyer on a RabbitMQ Queue, the waiting room, and answers at once. Celery Admission Workers, 3 instances with 32 slots each, take buyers from the front of the Queue and run their checkout in PostgreSQL. The buyer's time runs until that checkout commits.

It costs about $705 per month: $260 for PostgreSQL, $210 for the workers, $140 for the App Servers, $70 for RabbitMQ and $25 for the ALB. Three props differ from their defaults, and each one is the lesson:
- **96 admission slots: 3 instances × concurrency 32.** That is fewer than the database's 100 transaction slots, so the workers never ask the database for more checkouts than it can run at once. Nothing piles up inside the database, and nothing is refused. While the line is long, every slot is busy, so the line moves about as fast as the database allows.
- **Max depth 500,000.** At the default 100,000 the line overflows during the rush: the Queue refuses buyers, and about 2.5% of requests fail. 500,000 has room for everyone who arrives in the first seconds, several times over.
- **Service time 5 ms,** the admission work the statement gives.

The day before the sale, the p95 to a finished checkout is about 80.6 ms. When the sale opens, nobody sees an error and nobody is lost; the p95 to a finished checkout is about 34.5 s, against the 60 s goal. Averaged over the 90-second test, the workers are about 61% busy and the database about 44%: busy through the rush and the drain, and far less before and after.

This is not the same queue as a payment queue that answers the buyer at once and charges later. Here the buyer's checkout is the thing that waits, and the wait is judged. The waiting room keeps the work orderly: the database runs at the pace it can, and the buyers who can't be served yet hold a place in line instead of a failed request.

For the cost challenge, the search found nothing under 80% of the reference's cost: the best design it proved came in at 80%, just short of the target.

## Why the first try breaks
A common first try has an AWS ALB in front of 4 Go App Servers that run each checkout themselves in PostgreSQL. It costs about $565 per month and passes "The day before the sale" with a p95 of about 74.5 ms.

"The sale opens" breaks it. Each App Server holds a slot for the buyer's whole checkout, and 20,000 buyers a second need far more slots than 4 App Servers have. They fill up and drop requests, and about 61.4% of requests fail, with a p95 of about 608 ms. Those buyers didn't get a slower checkout. They got an error page, in the first seconds of a sale they had waited for.

More App Servers don't fix it. With 16 of them, about 62.6% of requests still fail: now the crowd reaches the database, which can run 100 checkouts at once, and its queue overflows instead. That design also costs about $1,405 per month, over the budget.

The size of the admission pool cuts both ways:
- **Too few.** The default Celery workers, 2 instances with 8 slots each, admit far fewer buyers a second than the database could take. Nobody gets an error, but the line drains so slowly that the p95 wait passes a minute.
- **Too many.** 10 instances with 64 slots each send the crowd to the database again, just one step later. The database refuses checkouts past what it can run and queue, the workers retry, and after 3 failed tries a buyer is dropped: about 38,883 buyers lost. It also costs about $1,195 per month.

The point: when demand is far above what a system can take, a waiting room turns a stampede into an orderly line. Queue everyone at once, then admit them at a rate just under what the bottleneck can take: fast enough that the line moves, slow enough that the bottleneck never refuses.

## What the simulator leaves out
Real waiting rooms hand out signed tokens, keep the buyer's page polling for its place in line, block bots, and stop admitting when the stock runs out; here every buyer gets to check out, and the line's order is all that's modelled. Admission here is paced by the number of worker slots. Real systems often pace by a set rate instead, and tune it while the sale runs.

## Things to try
- Lower the Queue's max depth to the default 100,000 and run "The sale opens". Count the refused buyers.
- Raise the Admission Workers to 10 instances with 64 slots each and run it again. Where do the lost buyers come from?
- Lower them to 2 instances and watch the p95 wait.
