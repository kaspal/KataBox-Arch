# Editorial

## Where the load goes

Ten calls a second is little traffic for the servers. What runs out first is the provider account: 1,000,000 tokens a minute, shared by twenty customers. A typical call is about 700 tokens in and 150 out, about 850 tokens, so a normal day spends about 10 × 850 × 60 ≈ 510,000 tokens a minute by the means, a little more in practice because the long calls pull the average up. The request limit is far away: 10 × 60 = 600 of 4,000 a minute.

Each customer's plan of 60,000 tokens a minute is 1,000 tokens a second. On a normal day a customer sends about 0.5 calls a second, about 425 tokens a second: well inside its plan.

In the runaway test, one customer's agent sends 60 times its usual traffic, about 30 calls a second. With the other nineteen customers' 9.5, that is about 39.5 × 850 × 60 ≈ 2,000,000 tokens a minute, twice the account. The provider's limit is a bucket holding one minute's allowance, so it lasts about a minute and then refuses whatever comes, from any customer.

The usage records are small, but each one is a separate write to the warehouse: about 100 ms in the Worker and about 300 ms in the warehouse.

## The reference design

The customers' apps (Timeout 30,000 ms, because a long answer takes several seconds) call a LiteLLM API Gateway. The gateway is wired to a Rate Limiter, Redis token bucket, with its Count set to Tokens (prompt + answer), a Limit of 1,000 tokens a second (the plan's 60,000 a minute) and a Burst of 15,000 tokens. The limiter keeps one bucket per API key. Each call takes its own prompt and answer tokens from it, so the limit is the plan itself, not a guess at how many calls the plan is worth. The Burst is 15 seconds of a plan: an ordinary customer's calls arrive at random, and a few long ones sometimes come close together. With a Burst of 5,000, about 0.93% of ordinary calls get a 429 on a normal day, and availability falls under 99.9%.

Behind the limiter, a Go App Server (2 instances) calls a Claude API card, held at the account's 4,000 requests and 1,000,000 tokens a minute, answers the customer, and publishes the call's usage record to an Apache Kafka Stream (6 partitions). A Celery Worker (2 instances) consumes the Stream and writes each record to a ClickHouse Data Warehouse.

It costs about $98,764 per month, 76% of the budget. Almost all of it is tokens: $97,911 for the Claude API. ClickHouse costs $250, Kafka $153, the gateway, App Server and Worker $140 each, and the limiter $30. A normal day has a p95 of about 5.9 s from call to usage recorded, no errors, and nothing lost. The App Server is about 25% busy, the Worker about 27%, the warehouse about 39%.

"One customer's agent calls the API in a loop" runs for 120 seconds with that customer at 60 times its traffic. Its bucket lets 1,000 tokens a second through and refuses the rest, which counts as success. The model gets the nineteen other customers' traffic plus at most 60,000 tokens a minute from the loop: about 485,000 + 60,000 ≈ 545,000 tokens a minute by the means, well under the account. There are no errors, and the p95 is about 5.6 s.

"The billing warehouse is unreachable for 30 s" stops the warehouse 20 seconds in. This test allows a p95 of 90 s, because the invoices are built at the end of the month and a late record is fine; a lost one is not. The customers don't notice: the App Server publishes to Kafka and answers. The Worker's writes fail, and the Stream keeps each record in its log and tries again until the warehouse is back. Nothing is lost, there are no errors, and the p95 is about 47.4 s. With a RabbitMQ Queue in place of the Stream, a record gives up after its 3 retries: about 195 usage records are lost, calls you paid for and can't bill.

For the cost challenge there is no target: the search found nothing cheaper than the reference by a useful margin (its best proof cost 100% of it). The tokens are 99% of the bill, and every design pays for the same tokens on a normal day.

## Why the first try breaks

A common first try is the same design without the limiter: the gateway sends calls straight to the App Server. It costs about $98,734 and passes "A normal day" and the warehouse outage just like the reference.

In the runaway test nothing stands between the loop and the account. Once the minute's allowance is spent, the provider refuses calls with 429s, and the nineteen customers who did nothing wrong lose their calls along with the runaway's. The test ends with about 30.6% errors. The usage records of all the calls that did get through pile up behind the Stream's 6 partitions, so the p95 from call to recorded usage passes a minute as well (about 66.4 s). The bill grows too: priced as a month, that run costs about $233,298, against $99,069 for the reference in the same test, and most of the extra tokens are past the customer's plan.

A limit on requests instead of tokens doesn't fit a token plan. A Count of Requests with a Limit of 1 call a second and a Burst of 5 refuses about 0.16% of ordinary calls on a normal day (a few calls close together are enough), and it still lets a customer with long prompts spend more tokens than its plan.

The point is this: a shared provider account is a shared resource, and the provider can't tell your customers apart. Only your edge can. Hold each customer to its plan there, in the plan's own unit, and check that all the normal traffic plus one customer at its quota still fits under the account. Then meter what you let through on a path that keeps every record, because a call you can't bill is the provider's bill without your revenue.

## What the simulator leaves out

The Rate Limiter takes a call's prompt and answer tokens from the bucket as the call arrives, as if it knew the answer's length in advance; a real gateway counts the prompt up front and settles the answer after the call. A gateway card can't call a model in the simulator, so an App Server makes the call. The usage record is written one row at a time; a real loader batches rows into larger inserts, which a warehouse handles much better. Duplicate records (a write that succeeded but whose answer was lost, then retried) are not simulated; a real billing table needs a unique call id to remove them. Monthly invoicing, plan tiers and overage pricing are not simulated. Prices are the registry's teaching prices for the Claude API ($2 per million input tokens and $10 per million output tokens), and a run's tokens are priced as if the peak lasted a month.

## Things to try

- Remove the Rate Limiter and run the runaway test. Work out when the account's minute of tokens runs out at about 2,000,000 tokens a minute of demand.
- Set the limiter's Burst to 5,000 and run "A normal day". Look at which calls get refused.
- Replace the Kafka Stream with a RabbitMQ Queue and run the warehouse outage. Then raise the Queue's "Maximum retries" and see how far that gets you.
