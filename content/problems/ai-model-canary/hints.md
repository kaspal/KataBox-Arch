## 1

A new model can fail in ways nobody tested for. When it does, how many of your users see it, and for how long? Look at the Microservice's deploy settings: what do they do today?

## 2

With the defaults, a deploy reaches every instance at once (Rollout per stage 100%, Bake time 0), and nothing rolls it back until a person does. Send the new build to a small share of the instances first, wait before the next stage, and turn on Automatic rollback so the health checks undo a bad stage. Turning on rollback alone is not enough: for those first seconds, everyone still gets the bad model. Also check the GPUs: about 45 requests are in flight at peak.

## 3

An AWS ALB in front of a Microservice with 2 instances, Rollout per stage 10%, Bake time 60 s and Automatic rollback on. It calls vLLM with 2 instances and 64 Batch slots per GPU.
