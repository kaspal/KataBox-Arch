## 1

Count the tokens of the full suite in a minute and compare them with the account. Then ask who is waiting: the engineer behind a smoke test, or nobody? What happens to the smoke tests when the suite empties the account at night?

## 2

Give each kind of evaluation its own model card: the smoke tests on a real-time card, the suite on a card in batch mode, which skips the per-minute limits and costs half. Then size the suite's path for the deadline: cases a second × seconds per case is how many Worker slots are busy, and a slow provider night adds 2 seconds to every call. Do the same for the warehouse: writes a second × 0.3 s is how many of its slots are busy.

## 3

CI runners (Timeout 30,000 ms) → Go App Server → Claude API (real time). Airflow Scheduler → Amazon SQS Queue, with a Dead-Letter Queue → Celery Workers, 6 instances with a Concurrency per instance of 64 → Claude API with "API mode" set to "Batch (cheaper, slower)". Both the App Server and the Workers write to a ClickHouse Data Warehouse with 4 instances.
