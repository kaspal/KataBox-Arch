# Usage Quotas and Billing

## The product

Your company sells a writing assistant as an API. Twenty business customers call it from their own apps, each with its own API key. Behind it, every call goes to one company account with the Claude API, which allows 4,000 requests and 1,000,000 tokens a minute. When the account goes over that, the provider refuses calls with an HTTP 429, whichever customer spent the tokens.

Each customer's plan includes up to 60,000 tokens a minute, and at the end of the month each customer pays for the tokens it used. The invoices are built from a billing warehouse: every call that is answered must leave a usage record there (customer, prompt tokens, answer tokens). A record that never arrives is a call you paid the provider for and can't bill.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 10 requests/s |
| p95 time to first token | 2,500 ms or less |
| p95 from call to usage recorded (answer, then the warehouse write) | 15,000 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Lost usage records | none |
| Budget | $130,000 per month |

## The traffic

- **A customer's API call** (95%). Nineteen customers, each with its own API key, share this traffic evenly.
- **Calls from the customer whose agent runs away** (5%). The twentieth customer, with one API key. On a normal day it sends as much as any other customer.

A typical call sends about 700 tokens of prompt (1,800 at p95) and gets about 150 tokens back (400 at p95). Each call passes the API Gateway (and any Rate Limiter you put on the way), then an App Server calls the Model Inference card, answers the customer and publishes the call's usage record to a broker. A Worker takes the record from the broker and writes it to the warehouse. The time measured runs from the call until its usage record is written. A long answer takes several seconds, so the customers' apps (the Client card) wait up to 30 s for it: set the Client's Timeout to 30,000 ms. A long answer takes several seconds, so the customers' apps (the Client card) wait up to 30 s for it: set the Client's Timeout to 30,000 ms.

The Model Inference card's "Requests per minute limit" and "Tokens per minute limit" are your account's limits, 4,000 and 1,000,000: the simulator applies them to every Claude API card (the Inspector shows them, read-only).

A Rate Limiter keeps a token bucket for each API key. Its Count says what the bucket counts: Requests, or Tokens (prompt + answer). With Tokens, each call takes its prompt and answer tokens from the bucket, the Limit is tokens a second per key, and the Burst is how many tokens a key may spend at once. A call it refuses gets a 429 ("over your plan's quota"). For the nineteen ordinary customers that is an error; for the customer whose agent runs away, a refusal is what its plan says should happen, so it counts as a success.

When a broker can't hand a record on, a Queue retries it up to its "Maximum retries" and then drops it (or moves it to a Dead-Letter Queue, where nobody bills it either); a Stream keeps the record in its log and tries again until it succeeds.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **One customer's agent calls the API in a loop** and **The billing warehouse is unreachable for 30 s**. Your design has to pass all three.
