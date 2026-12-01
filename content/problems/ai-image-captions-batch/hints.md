## 1

Price one caption before you draw anything. How many tokens does a photo send, how many come back, and which of the two is most of the cost? Multiply by a month of photos and compare with the budget. Does anyone need this answer within seconds?

## 2

The Model Inference card has an "API mode". In real time you pay the full token price for speed nobody uses. In batch mode the token price is half, and work that can wait (like a caption due tomorrow) may use it. Then size the Workers: photos a second × seconds per call is how many calls are in flight, and the holiday doubles it. Give the Queue enough retries to outlast a 30-second outage.

## 3

Airflow Scheduler → Publish → Amazon SQS Queue (Maximum retries 10), with a Dead-Letter Queue wired to it → Consume → Celery Workers, 2 instances with a Concurrency per instance of 32. The Workers read the photo from Amazon S3, call a Claude API card with "API mode" set to "Batch (cheaper, slower)", and write the caption to DynamoDB.
