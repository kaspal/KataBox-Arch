# Support Bot with Human Handoff

## The product

Your company's support chat is answered by a bot built on a hosted language model. Most conversations end there. But when a customer types "I want to talk to a person", the bot writes a short summary of the conversation and opens a ticket in the helpdesk your human agents work in. That helpdesk is a SaaS product with its own API: usually quick, sometimes slow, now and then down. The customer should get "A person will reply to you by email within the hour" straight away, whatever the helpdesk is doing, and no ticket may go missing.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 10 messages/s |
| p95 latency | 6,000 ms or less |
| Availability | 99% or more |
| Errors | 1% or less |
| Lost tickets | none |
| Budget | $72,000 per month |

## The traffic

- **The bot answers a customer's message** (90%). The message reaches your App Servers, which call the model and return its answer.
- **The customer asks for a person: summarise and open a helpdesk ticket** (10%). The App Server calls the model to write the summary. Then the ticket goes to the helpdesk API, either through a Queue to a Worker that opens it, or by the App Server itself, waiting for the answer. The time measured is until the customer gets the reply; with a Queue, that is when the ticket is on the Queue.

A message sends about 600 tokens to the model (1,200 at p95: the conversation so far and the instructions) and gets about 60 back (150 at p95). Your Model Inference card is the Claude API with its defaults, except that your account's limits are a Requests per minute limit of 4,000 and a Tokens per minute limit of 1,000,000 (the simulator applies them to every Claude API card; the Inspector shows them read-only).

The helpdesk API answers in about 250 ms (1,200 ms at p99) and accepts up to 15 calls a second. You may draw it as a Third-Party API card with Provider "helpdesk", or leave it out: the calls reach the provider either way. A call that fails, times out or is refused fails the request that made it, unless it is retried. The client gives up after 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **The helpdesk's API slows to 20 s a call for a minute** and **The helpdesk is down for 45 s**. Your design has to pass all three.
