# Reverse ETL to a CRM

## The product

You run the data team of a subscription app with 20 million customers. Your models live in the Data Warehouse (Snowflake): each customer has a churn risk, a lifetime value and a plan recommendation. The marketing team works in a CRM, and they want those scores on every customer record there, so a campaign can target "high risk, high value" without asking you for a CSV.

That is reverse ETL: data flows out of the warehouse, back into an operational tool. A Scheduler finds the customers whose scores changed and puts them on a Queue, 100 customers to a batch. A Data Connector takes each batch, reads its rows from the warehouse and upserts them into the CRM with one API call.

The CRM is not yours. Its API allows your account **10 calls a second**. A call over the limit is refused with an HTTP 429, and the batch it carried is not written.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 4 batches/s (400 customers a second) |
| p95 time for a batch to reach the CRM | 30 s or less (60 s during a rescore) |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost batches | none |
| Batches left in a Dead-Letter Queue | none |
| Budget | $2,200 per month |

## The traffic

There is no user-facing API. The Scheduler publishes the batches to the Queue as the scores change.

- **Sync a batch of changed accounts** (100%). The Data Connector consumes a batch, reads it from the Data Warehouse (about 300 ms) and calls the CRM (about 250 ms at the median, 1.5 s at p99). The time is measured from the moment the batch is published until the CRM has accepted it.

How fast the sync goes is up to the connector. Each slot (Instances × Concurrency per instance) works on one batch at a time and keeps it for the whole read and call, about 0.75 s in all. The Data Connector's "API rate limit" field is not simulated: the slots are what set the pace.

A batch whose call fails goes back to the Queue and is tried again after a short wait ("Maximum retries", with the wait doubling each time). When the retries run out, the batch goes to a Dead-Letter Queue if one is wired, and is lost otherwise.

A few times a month the data science team ships a new model, and every customer's score changes at once.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above.

One more test is hidden, and you see only its name: **A new churn model rescores every customer: 4 times the batches for 30 s**. Your design has to pass both.
