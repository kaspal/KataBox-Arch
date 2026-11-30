## 1

The downloads and uploads already skip your servers. Which request still makes the app wait for seconds, and what does the app do with its other requests while it waits?

## 2

Every request that waits on the scanner holds one of the app's slots. If the scanner gets slower, the same traffic needs more slots, and the browser gives up after 5 seconds anyway. Let the app record the upload and answer at once, and let something else wait for the scanner.

## 3

Have the Link API publish a scan job to an SQS queue after it records the upload. Consume it with Celery scan workers (3 instances, concurrency 64) that call the scanner and then mark the link live in PostgreSQL. Keep the Client wired straight to S3 for the file parts.
