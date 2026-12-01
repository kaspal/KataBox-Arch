# Image Generation Queue

## The product

Your app turns a written prompt into an image. It runs its own image model on two GPUs it rents by the month. There are two plans. Paid users watch a progress bar until their image appears, and they pay for it to appear quickly. Free users submit a prompt and find the image in their gallery later; on a busy evening that can take minutes, and they accept it. Free images are most of the traffic, and they come in waves: when a post about the app spreads, free sign-ups pour in.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 8 images/s |
| p95 latency (paid images, from submission until the image is ready) | 20 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $2,500 per month |

## The traffic

- **Generate an image (paid plan)** (50%). The request may pass an edge card, reaches your App Servers, and they publish a job to a Queue. A Worker takes the job and calls a Model Inference card. It is measured from submission until the image is ready.
- **Generate an image (free plan)** (50%). The same route. A free job is marked as bulk work, and it is measured by the submission's answer only: nobody watches it, so the p95 limit is decided by paid images.

## Your GPUs

The image model writes an image as about 400 image tokens (480 at p95), one after another, after reading a prompt of about 80 tokens. Use an **NVIDIA Triton** Model Inference card and set its Model type to "Chat (text generation)", the card's mode for models that write their output token by token. Keep the card's speeds: one image alone is written at 80 tokens a second, about 5 s.

Triton batches: one GPU works on up to **Batch slots per GPU** images at once (64 on this card, the most your model fits in memory), and every image in the batch slows the others. With a full batch, each image is written at half speed. A job that finds every slot busy waits. The card's **Instances** are its GPUs, and each costs $734 a month.

A Worker keeps its slot for the whole model call. A Queue hands jobs out in arrival order, unless its "Live before bulk (priority)" setting is on: then every job not marked bulk is handed out before any bulk job.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A free-tier rush: five times the free images** and **A paid-plan promotion: twice the paid images**. Your design has to pass all three.
