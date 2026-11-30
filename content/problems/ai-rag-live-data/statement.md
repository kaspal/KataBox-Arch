# RAG over Live Data (Freshness)

## The product

Your marketplace has a shopping assistant. A shopper asks "is this sofa in stock in grey, and what does it cost?" and the assistant answers from the product catalogue: it embeds the question, finds the closest products in a vector index, and has a language model write the answer from them. The catalogue changes all day: merchants change prices, stock levels and descriptions about 20 times a second. An answer that quotes yesterday's price is worse than no answer, so a change must reach the assistant's index within seconds of the merchant saving it.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 25 requests/s |
| p95 latency (questions: until the answer; changes: until the new vector is in the index) | 10,000 ms or less |
| Availability | 99% or more |
| Errors | 1% or less |
| Lost changes | none |
| Budget | $60,000 per month |

## The traffic

- **A shopper asks the assistant about a product** (20%). The request reaches your App Servers, which embed the question with an embedding model, search the vector index (top 20) and call the chat model. A question sends about 1,000 tokens (1,800 at p95: the question and the products found) and gets about 100 back (220 at p95).
- **A merchant changes a product's price, stock or description** (80%). The App Server writes the change to the product catalogue, an SQL database, and the merchant's screen confirms it at the commit. The database then publishes the committed change to a Stream (change data capture). A consumer of that Stream embeds the product's new text (about 400 tokens, 800 at p95) and writes the vector to the index. The time measured runs from the merchant's save until the vector is written: that is how fresh the answers are.

There are about 2 million products. The chat model is the Claude API with its defaults, except that your account's limits are 4,000 requests and 1,000,000 tokens a minute (the simulator applies them to every Claude API card; the Inspector shows them read-only). Embeddings run on your own GPUs: a Triton Model Inference card with Model type "Embeddings". The client gives up after 5 s.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A big merchant imports a new price list: six times the changes** and **The change stream is down for 20 s**. Your design has to pass all three.
