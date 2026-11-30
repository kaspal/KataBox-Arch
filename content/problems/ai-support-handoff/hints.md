## 1

What does the customer who asked for a person actually need to hear back? Is it "your ticket number is 4182", or "a person will reply soon"? And what happens to that customer's request when the helpdesk takes 20 s to answer and the client gives up after 5?

## 2

The ticket doesn't have to exist before you answer the customer; it has to exist, eventually, for sure. Put the hand-off on a Queue and let a Worker open the ticket. Then a slow helpdesk only makes the Worker wait, and a helpdesk that is down makes the Worker retry. Count the retries: an outage of 45 s has to fit inside them.

## 3

Keep the Go App Servers (2 instances) calling a Claude API Model Inference card with its defaults. Publish hand-offs to an Amazon SQS Queue with Maximum retries 10, consumed by a Celery Worker with its defaults that calls the helpdesk.
