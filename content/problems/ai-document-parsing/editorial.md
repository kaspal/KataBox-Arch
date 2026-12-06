# Editorial

## Where the load goes

Six documents a second is light traffic; the work per document is what takes time. A Worker reads the file (about 50 ms), waits for the OCR service (about 1.5 s at the median), then waits for the model: about 1.1 s to the first token, about 0.3 s to read 1,500 tokens, and about 1.5 s to write 150 tokens at 100 tokens a second. That is about 4.5 s a document, so about 6 × 4.5 ≈ 27 documents are in a Worker at any moment. The model account is far away: 6 × 1,650 × 60 ≈ 600,000 tokens a minute of 2,000,000.

The hard part is the failures, and there are two kinds. An OCR outage is temporary: the same document goes through once the service is back. A damaged file is permanent: it fails every try. The Queue can't tell them apart, so one setting, "Maximum retries", has to suit both.

The Queue waits 1, 2, 4, 8, 16 and then 32 seconds between tries. After n retries a document has waited:

| Retries | Total wait |
| --- | --- |
| 3 | 7 s |
| 4 | 15 s |
| 5 | 31 s |
| 6 | 63 s |
| 8 | 127 s |

To ride out a 30-second outage, the waits must add up to more than 30 seconds. But a damaged document spends all of that time failing, and until its last try it isn't done: it counts as a late document.

## The reference design

A Web client uploads to a Go App Server (2 instances), which stores the file in Amazon S3 and publishes the document to an Amazon SQS Queue with "Maximum retries" at 6, wired to a Dead-Letter Queue. Two Celery Workers with a Concurrency per instance of 32 consume it; each reads the file from S3, calls the OCR service and a Claude API card, and saves the fields to a PostgreSQL claims database.

It costs about $76,183 per month, 76% of the budget: $75,545 of tokens, $260 for PostgreSQL, $140 each for the App Server and the Workers, $80 for S3 and $18 for SQS. A normal day has a p95 of about 7.5 s from upload to fields saved, with no errors. The Workers are about 44% busy.

Each prop changed from its default has a reason:
- **Dead-Letter Queue wired to the Queue.** A damaged document that fails its last try is kept there for the claims team, not dropped.
- **Maximum retries: 6.** 63 seconds of waits, about twice the outage. With 5 (31 s) the reference only just passes the outage, with a second to spare; with 4 (15 s), readable documents run out of tries while the OCR service is down and land in the Dead-Letter Queue, and the test fails on them. At the other end, 8 retries (127 s) keep each damaged document failing for over two minutes, and the damaged-files test reaches a p95 of about 53.4 s.
- **Concurrency per instance: 32.** The default of 8 gives 16 slots for about 27 documents in flight: the Queue grows all run long and a normal day reaches a p95 of about 62.5 s. A slot mostly waits on OCR and the model, so more slots per instance cost nothing extra.

"A partner's scanner sends damaged files" runs for three minutes with about one document in ten damaged. Each damaged document fails in the Worker within about 100 ms, before any OCR or model call, so the retries cost the Workers almost nothing. After its sixth retry, about 63 seconds after the upload, it moves to the Dead-Letter Queue. About 90 to 95 damaged documents end there, under the test's allowance of 160 (it allows damaged ones, since that is where they belong). Readable documents are not held up: the p95 is about 7.8 s, and nothing is lost.

"The OCR service is down for 30 s" makes every OCR call fail from 20 to 50 seconds (each after a 1-second connect timeout). The Workers are about 53% busy, with the failing calls and the retries. Every readable document that fails is still within its 63 seconds of retries when the service comes back, and goes through then. This test allows a p95 of 75 s, because during an outage documents have to wait; the reference has about 44.7 s, with no errors, nothing lost and nothing dead-lettered.

For the cost challenge there is no target: the search found nothing cheaper than the reference by a useful margin (its best proof cost 100% of it). Tokens are 99% of the bill.

## Why the first try breaks

A common first try is the same pipeline with the Queue's defaults: 3 retries and no Dead-Letter Queue. It costs the same $76,183 and passes a normal day just like the reference.

The damaged files break it. Each one fails, waits 1, 2 and 4 seconds, fails its third retry, and has nowhere to go, so it is dropped. About 106 documents are lost in three minutes, and nothing is left to tell the claims team which claims are missing a paper. The OCR outage breaks it as well, for a second reason: 7 seconds of retries are far shorter than 30 seconds of outage, and about 109 readable documents are lost.

Fixing only one half doesn't work either:
- **A Dead-Letter Queue with 3 retries** passes the damaged files, but in the outage readable documents use up their tries and are dead-lettered: claims nobody processed.
- **20 retries and no Dead-Letter Queue** survive the outage, but a damaged document now fails for minutes before it is finally dropped. The damaged-files test reaches a p95 of over a minute, against 30 s.

The point is this: retries are for failures that go away, and a dead-letter queue is for the ones that don't. Size the retries from the backoff to outlast the outages you expect, no more, and give every message a place to go after its last try, where a person can see it.

## What the simulator leaves out

A damaged file fails in the Worker as soon as it is opened; a real one might get partway through the OCR (and be billed for it) before it fails. Real queues usually count deliveries rather than retries (SQS's `maxReceiveCount`), and their backoff is set by the visibility timeout rather than a fixed doubling. A real pipeline would also tell the two failures apart: a file that can't be opened needs no retry at all and can go straight to the Dead-Letter Queue, while an OCR timeout gets the full backoff. Nobody reads the Dead-Letter Queue here; in practice, alert on it and give the claims team a way to replay a document once it is fixed. OCR prices are not simulated, and the extraction quality is not measured at all.

## Things to try

- Set "Maximum retries" to 4 and run the OCR outage. Then try 5, and compare the total wait with the outage.
- Set "Maximum retries" to 8 and run the damaged files. Find how long a damaged document now spends failing.
- Remove the Dead-Letter Queue and count the documents lost in each hidden test.
