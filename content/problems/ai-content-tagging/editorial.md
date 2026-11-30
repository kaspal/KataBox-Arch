# Editorial

## Where the load goes

Every upload makes three calls: a write to Object Storage, one classifier call and one write of the tags. The classifier is the only slow one. On Triton a call takes about 5 ms to start, then reads about 600 tokens at about 5,000 tokens a second (120 ms), then writes its one-token answer: about 130 ms in all. At 250 uploads a second that keeps about 33 photos in flight, so the one GPU instance and its 64 Batch slots are about half busy on a normal day. It can finish at most about 64 ÷ 0.13 ≈ 480 photos a second.

The hidden test, "Midnight on New Year's Eve", triples the traffic from second 20 to second 60: 750 uploads a second for 40 seconds. That is about 270 a second more than the GPU can finish. Something has to wait. The design decides what waits: the user's upload, or the tags.

## The reference design

An AWS ALB sends the uploads to 2 Go App Servers. Each one writes the photo to Amazon S3 and publishes a message to a RabbitMQ Queue, and the user's request is done. 2 Celery Workers with Concurrency per instance raised from 8 to 64 consume the queue, call one NVIDIA Triton card (1 instance, Model type Classifier, the default 64 Batch slots per GPU) and write the tags to DynamoDB.

Concurrency is raised because a worker holds its slot through the 130 ms classifier call: at the default 8 slots, 2 Workers have 16 slots, and they would feed the GPU only about 120 photos a second. With 128 slots they keep the GPU's 64 slots full whenever there is a backlog. A worker slot mostly waits on the GPU, so the extra slots don't change the Workers' price.

It costs about $4,845 per month: $3,321 for S3 (the writes of 250 photos a second), $734 for the Triton GPU, $415 for DynamoDB, $140 each for the App Servers and the Workers, $70 for RabbitMQ and $25 for the ALB. On a normal day the GPU and the Workers are each about 52% busy, the p95 to completion is about 508 ms, and there are no errors.

At midnight, the queue takes the extra photos as they come. The App Servers still only write to S3 and publish, so no upload fails. The GPU runs flat out and works through the backlog during and after the burst: tags arrive late, with a p95 to completion of about 22 s (at most about 23 s over 20 seeds, under the test's 60 s limit), and no photo is lost. The GPU is about 85% busy over the whole run. It was sized for an ordinary day and never had to grow.

For the cost challenge, the proof search found nothing below 92% of the reference's cost ($4,443): the photo writes and the one GPU are most of the bill, and the design needs both. This problem has no cost challenge.

## Why the first try breaks

The obvious first try calls the classifier from the App Server, inside the upload: the same ALB and 2 Go App Servers, S3, one Triton card and DynamoDB, without the queue and the Workers. It costs about $4,635. On a normal day it looks better than the reference: the p95 is about 316 ms, because nothing waits in a queue, and there are no errors.

At midnight it breaks. The GPU can finish about 480 photos a second and 750 arrive, so the calls queue at the GPU. Each waiting upload keeps its App Server slot, so the App Servers' 128 slots fill up as well, and new uploads are dropped at the door: about 18.4% of all uploads fail, and the App Servers drop about 9,200 of them. The tag was never what the user was waiting for, but the upload failed because of it.

Making the inline design survive costs more than it looks. A second Triton instance ($5,369 in all) still fails about 9.1% of the uploads, because the App Servers' slots are the next limit; it takes 2 Triton instances and 4 App Servers ($5,509) to carry the burst inline. That is a GPU paid for all month to be busy for a few minutes a year.

The point is this: work the user doesn't wait for belongs behind a queue. Then a burst turns into a delay in the background work instead of errors in the foreground, and the expensive tier can be sized for an ordinary day.

## What the simulator leaves out

The classifier's accuracy is not simulated, and neither are the photos' pixels: a photo is a size in tokens. Thumbnails, duplicate detection, the search index built from the tags and the app showing "tags pending" are not modelled. The GPU's price is a teaching figure for a g5.xlarge-class server, and its time per photo comes from the card's Time to first token and Prompt speed. The queue keeps every message it accepts; a real queue's memory or disk limits are not reached in this test.

## Things to try

- Remove the queue and the Workers from the reference and wire the App Servers to the GPU and DynamoDB. Run "Midnight on New Year's Eve" and watch the App Servers' drops.
- Set the Workers back to 8 slots each and run "A normal day". Where does the backlog build up?
- Give the first try 2 Triton instances and run the hidden test again. Which card is the limit now?
