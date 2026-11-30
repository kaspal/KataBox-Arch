## 1

A provider limits you twice: requests a minute and tokens a minute. A chunk is small, about 265 tokens, but there are a lot of them. Work out both numbers for a normal hour and for 9 a.m., and see which limit you meet first.

## 2

At 9 a.m. you send 240 chunks a second, 14,400 a minute, almost twice the 8,000 the account allows, and the morning peak is not a burst a minute's allowance can absorb. The traffic is steady and high all day, which is exactly when running the model yourself pays off. Size your GPUs by how many chunks are in flight at once: chunks a second × the seconds each one takes.

## 3

Put an AWS ALB in front of a Go App Server card (2 instances) and call an NVIDIA Triton card with its default 2 Instances and Batch slots per GPU at 64, with Model type "Chat (text generation)". At 9 a.m. about 80 chunks are in flight, of 128 GPU slots.
