# Daily Partner Exports

## The product

A grocery marketplace sells the products of 600 brands. Every morning each brand, a partner, gets a file with yesterday's sales of its products: units, prices and stores. The files go to a shared Object Storage bucket (Amazon S3), one folder per partner, and the partners' own systems collect them at 06:00. The day's sales are ready to export at 05:30, so the export has a window of 30 minutes.

Today the export is a script on one machine. It builds the files one after another: read the partner's sales, write the file, move on to the next partner. It usually finishes in under 25 minutes. The data team wants a design that still finishes on a bad night.

## What you must meet

| Goal | Target |
| --- | --- |
| Job | 1,200 executor-seconds in 600 tasks, one per partner, starting at 0 s |
| Deadline | the whole export finishes within 1,800 s (30 minutes) of its start |
| Errors | 0.1% or less |
| Budget | $280 per month |

The monthly cost is what the cards would cost if they ran all month, the same rule as every other problem. A Batch Compute node costs $175 a month. Prices are the registry's teaching prices.

## The traffic

- **Write tonight's sales file for each partner** (a job). A scheduler starts it at 0 s, and it splits into 600 tasks, one per partner. Building a file takes about 2 executor-seconds on average: the biggest partner's file takes about 25 s, most take 1 to 2 s. Each run of a task varies a little (up to about 1.5 times at worst), and every task pays the Batch card's task overhead (0.2 s by default). Then the task writes its file to Object Storage, which takes about 50 ms. The job finishes when its last file is written.

Model the job with a Batch Compute card wired with Query to an Object Storage card; a Scheduler card wired to the Batch card stands for the schedule. A Batch Compute node is an m5.xlarge-class machine with 4 vCPUs, so keep "Executors per node" at 4 or less. Parallel tasks = nodes × executors per node. Today's script, which writes one file at a time, is a Batch card with 1 node and 1 executor.

## The tests

One test is visible. You can run it as often as you like:

- **A regular night**: the export runs with nothing going wrong.

One more test is hidden, and you see only its name: **Partner storage is slow tonight: each upload takes 2 s longer**. Your design has to pass both.
