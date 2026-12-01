# Editorial

## Where the load goes

An image is about 400 tokens. With B of a GPU's 64 slots busy, each image is written at 80 × (1 − 0.5 × B ÷ 64) tokens a second, so a full GPU writes 64 × 40 = 2,560 tokens a second: 6.4 images a second, each taking about 10 s. Two GPUs make at most about 12.8 images a second.

A normal evening is 8 images a second, about 3,200 tokens a second: the two GPUs are about 37% busy, and nothing waits. The free-tier rush is 4 paid and 20 free images a second, 24 in all, almost twice what the GPUs can make. About 11 jobs a second more arrive than leave, so a backlog grows for the whole test. Nothing can make it vanish short of buying GPUs: it has to wait somewhere. The design decides who waits.

## The reference design

The Web client sends prompts to a Go App Server card (2 instances), which publishes each job to a RabbitMQ Queue with "Live before bulk (priority)" on. Celery Workers (2 instances, Concurrency per instance 64) take jobs and call an NVIDIA Triton card with 2 Instances (2 GPUs), Batch slots per GPU at 64 and Model type "Chat (text generation)". It costs about $1,818 per month: $1,468 for the 2 GPUs, $140 for the App Servers, $140 for the Workers and $70 for the Queue.

On a normal evening the GPUs are about 37% busy and the paid p95 is about 7.4 s. In the rush, the GPUs run full (about 97% busy) and the backlog of free jobs grows in the Queue. Each paid job is handed out before every free job, so it waits only for the next slot to free up, a fraction of a second, and then takes about 10 s in a full batch. The paid p95 is about 10.7 s, 54% of the limit. In the promotion, 8 paid and 4 free images a second keep the GPUs nearly full, and the paid p95 is about 9.5 s.

Why each prop changed:
- **"Live before bulk (priority)" on the Queue.** This is the lesson: paid jobs go ahead of every free job, however long the free backlog is.
- **Concurrency per instance 64 on the Workers.** A Worker holds its slot for the whole model call, so the Workers decide how many jobs are on the GPUs. 2 × 64 = 128 Worker slots match 2 × 64 = 128 GPU slots: the GPUs stay full, and every extra job waits in the Queue, where the priority applies.
- **Model type "Chat (text generation)" on the Triton card.** The card's default mode, Classifier, writes one token per request; the image model writes 400.

Other sizes trade one thing for another:
- **Fewer Worker slots than GPU slots** keeps the batches lighter and each image faster. At 32 per instance (64 jobs on the GPUs), the paid p95 in the rush drops to about 7.4 s, but the GPUs make at most about 9.6 images a second instead of 12.8, so the free backlog clears more slowly. At the default 8 per instance (16 jobs on the GPUs), the GPUs make about 3 images a second and even a normal evening fails, with a paid p95 of about 23.7 s.
- **More Worker slots than GPU slots** breaks the priority. At 128 per instance, 128 extra jobs wait on the GPU card itself, in arrival order, and most of them are free. The paid p95 in the rush is about 20.6 s, over the limit.
- **One GPU** passes the normal evening and the rush (free users wait longer), but fails the promotion: 8 paid images a second are more than 6.4, and the paid p95 is about 34.5 s. The promotion is there so a design can't pass by leaving free users to wait forever.

The cost challenge found no design under 80% of the reference's cost that passes (its best cost 90%): two GPUs are most of the bill, and one is not enough.

## Why the first try breaks

A common first try is the same design with the Queue's default: jobs in arrival order. It costs the same $1,818 and passes "A normal evening" with the same p95 of about 7.4 s, because on a normal evening nothing waits. It passes the promotion too (about 9.5 s): 12 images a second still fit.

In the rush, every paid job joins the back of the same line as the free jobs. The line grows by about 11 jobs a second, so a paid job that arrives a minute in waits behind several hundred free ones. The paid p95 is about 56.6 s, almost three times the limit. Adding GPUs doesn't fix it within the budget: with 3 GPUs (about $2,622 a month, over the budget) the line still grows and the paid p95 is about 31.9 s; 4 GPUs pass the rush (about 9.2 s) at about $3,426 a month.

The point is this: when demand is more than the GPUs can make, someone waits, and you choose who. A priority queue in front of the GPUs lets the users who pay skip the line, and it only works if the line is in the queue: give the Workers as many slots as the GPUs have, no more.

## What the simulator leaves out

Image quality and the details of a diffusion model are not simulated: an image is a fixed number of output tokens, written at the card's speed, slowed by a full batch along a straight line (a modelling choice). Free jobs are measured by the submission's answer, so the judge can't see how long a free user waits; the promotion test keeps the GPUs from being too few. A real priority queue can starve bulk work for good under a paid flood; here that would only show as a backlog. GPU memory is not simulated: the limit of 64 images per GPU comes from the statement. Prices are the registry's teaching figures.

## Things to try

- Turn off the Queue's priority in the reference and run the rush. Watch the paid p95 climb as the line grows.
- Set the Workers' Concurrency per instance to 128 with the priority on. Where do the extra jobs wait?
- Set it to 32 and compare the paid p95 in the rush with the reference's. What did you give up for it?
