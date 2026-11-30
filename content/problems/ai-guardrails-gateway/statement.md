# Guardrails and PII Redaction Gateway

## The product

Your company runs a customer assistant in its mobile app. Before a user's message reaches the language model, your Assistant service sends it to a safety classifier that you host yourself on NVIDIA Triton. The classifier labels unsafe messages and finds personal data (card numbers, addresses, phone numbers) so the service can mask it before the text leaves for the Claude API. The rule from the legal team is strict: a message that hasn't been checked never reaches the model. If the check can't be done, the message is refused and the user is asked to try again.

The same Assistant service also serves the rest of the app's API, mostly users opening their past conversations, which are read from a database and never touch a model.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 requests/s |
| p95 latency | 500 ms or less |
| Availability | 99% or more |
| Errors | 1% or less |
| Budget | $200,000 per month |

## The traffic

- **Send a message to the assistant** (4%). The request may pass an API gateway, reaches your App Servers, and the App Server calls the classifier (a Model Inference card with Model type Classifier), then the chat model. Both calls are required. A message carries about 400 tokens (900 at p95: the instructions, recent turns and the new message), and the answer is about 50 tokens (100 at p95). On Triton a check takes about a tenth of a second; the Claude API takes about 1.7 s for a typical answer.
- **Open a past conversation** (96%). The request may pass the API gateway, reaches your App Servers, and the App Server reads the conversation from the conversations database. There are about 2,000,000 conversations, some opened much more often than others (a Zipf popularity of 0.8).

An App Server keeps its slot for as long as its calls take. Your account allows the Claude API 4,000 requests a minute and 2,000,000 tokens a minute (the simulator applies them to every Claude API card, and the Inspector shows them, read-only). The client gives up after 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **The safety classifier slows to a crawl**. It allows 3% errors and 97% availability, because a message that can't be checked must be refused. Your design has to pass both.
