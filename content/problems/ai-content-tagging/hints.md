## 1

Who is waiting for the tags? The user waits for the photo to be stored, not for the labels. If uploads triple for a while, which card runs out of room first, and what happens to an upload that is waiting on it?

## 2

Photos in flight at the GPU = photos a second × time per photo. At 250 a second and about 130 ms each, that is about 33 of the 64 Batch slots. Three times the traffic needs about 100, so for a while the GPU can't keep up. If the App Server calls the classifier itself, every upload waits for a GPU slot, and the App Server's own slots fill up too. Put a broker between the upload and the tagging: the burst then waits in the broker, and the GPU works through it afterwards.

## 3

Put an AWS ALB in front of 2 Go App Servers that write the photo to Amazon S3 and publish it to a RabbitMQ Queue. 2 Celery Workers with 64 slots each consume it, call one NVIDIA Triton card (1 instance, Model type Classifier) and write the tags to DynamoDB. The GPU stays sized for an ordinary day.
