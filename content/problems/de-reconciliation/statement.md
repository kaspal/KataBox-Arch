# Financial Reconciliation

## The product

You run the finance data platform of a payment company. Every night the card processor sends a settlement file: every transaction it settled for your merchants that day, with its amount and fees. Before the company pays the merchants out, a Batch Compute job (Apache Spark on Amazon EMR) matches each transaction in the file against your own ledger, merchant by merchant, and writes the result to a Data Warehouse (Snowflake): matched, missing on one side, or different amounts. Finance reviews the mismatches, and the payout file goes to the bank before its cut-off at 6 a.m. Miss the cut-off and thousands of merchants are paid a day late.

The settlement file usually lands at midnight, which leaves six hours. Now and then the processor has a bad night and the file arrives hours late. The cut-off doesn't move.

The work is split by merchant, one task per merchant group. Your merchants are very uneven: most are small shops, and one is a large ride-hailing platform that alone has about 12% of all transactions.

**Scaled time.** The real window is 6 hours. The simulator runs minutes, so time is scaled down 30 times: 1 simulated second stands for 30 real seconds, and the window is 720 simulated seconds. The whole job is 3,200 executor-seconds of work in the simulator (about 27 real executor-hours). Every number below is in simulated time.

## What you must meet

| Goal | Target |
| --- | --- |
| Job | 3,200 executor-seconds in 2,000 skewed tasks, starting at 0 s |
| Deadline | the whole job finishes within 720 s of its start (240 s when the file is four hours late) |
| Errors | 0.1% or less |
| Budget | $2,600 per month |

The monthly cost is what the cards would cost if they ran all month, the same rule as every other problem (a Batch Compute node costs $175 a month on demand; Snowflake bills only while it is awake). Prices are the registry's teaching prices.

## The traffic

- **Reconcile last night's settlements against the ledger** (a job). It starts at 0 s and splits into 2,000 tasks, one per merchant group. The task sizes follow the merchants' transactions: the ride-hailing platform's task is about 391 executor-seconds of work, the next one about half that, and most tasks take well under a second. Each task waits for a free executor, holds it for its work (each run varies a little, up to about 1.5 times at worst, plus the task overhead), then reads the settlement file and the ledger extract from Object Storage and writes its result to the Data Warehouse. The job finishes when its last task does.

A Batch Compute node is an m5.xlarge-class machine with 4 vCPUs, so keep "Executors per node" at 4: the number of nodes is what you size. More executors per node are billed as a bigger machine, in proportion. Parallel tasks = nodes × executors per node. One task runs on one executor: more executors never make a single task shorter.

The Batch Compute card has a setting for this:

- **Salting (split hot tasks)**: the join adds a random "salt" to the hottest keys, so each of the biggest 1% of tasks is split into this many equal pieces that run on different executors.

## The tests

One test is visible. You can run it as often as you like:

- **An ordinary night**: the file arrives on time, and the job has 720 s.

One more test is hidden, and you see only its name: **The settlement file arrives four hours late, and the bank's cut-off doesn't move**. Your design has to pass both.
