## 1

There are two kinds of failure here. An OCR outage is temporary: try again later and the document goes through. A damaged file is permanent: every try fails the same way. What does your Queue do with each kind, and where does a document go after its last try?

## 2

Wire a Dead-Letter Queue to the Queue, so a document that fails every try is kept for the claims team instead of lost. Then choose "Maximum retries" from the backoff: add up 1 + 2 + 4 + … seconds until the waits outlast a 30-second outage. Don't go much past that: a damaged document keeps counting as late until its last try is over.

## 3

Upload App Server → Amazon S3 and → Amazon SQS Queue (Maximum retries 6), with a Dead-Letter Queue wired to it → Consume → Celery Workers, 2 instances with a Concurrency per instance of 32 → S3, the Claude API and a PostgreSQL claims database. Six retries wait 1 + 2 + 4 + 8 + 16 + 32 = 63 seconds in all.
