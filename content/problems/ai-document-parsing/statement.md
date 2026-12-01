# Document Parsing (PDFs and Scans)

## The product

You run the intake of an insurance company. Customers file a claim by uploading its papers: invoices, receipts, medical reports, as PDFs or phone scans. For each document an OCR service turns the pages into text, and a language model reads the text and pulls out the fields the claim needs (dates, amounts, provider, policy number). The fields are saved to the claims database, and the customer sees them on the claim page a few seconds later.

Some files can't be read at all: a truncated upload, a password-protected PDF, a scan that is only a black page. Opening one fails every time, however often you try. Most days there are almost none. Sometimes a partner's scanner breaks and sends damaged files for hours. A damaged file must not vanish: someone in the claims team has to see it and ask the customer for a new copy.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak uploads | 6 documents/s |
| p95 from upload to fields saved | 30 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Lost documents | none |
| Readable documents in a Dead-Letter Queue | none |
| Budget | $100,000 per month |

## The traffic

- **Upload a document** (95%). The customer's app sends the file to an App Server, which stores it in Object Storage and publishes the document to a Queue, then answers. A Worker takes the document from the Queue, reads the file, calls the OCR service, sends the text to a Model Inference card and saves the fields to a SQL database.
- **Upload a damaged document** (5%). The same path, but the Worker fails on the file every time it opens it, before any OCR or model call. On a normal day there are none.

A document's text is about 1,500 tokens (4,000 at p95), and the extracted fields about 150 tokens (300 at p95). The OCR service is an outside provider (`ocr`): about 1.5 s a document at the median, 5 s at p99. The model account allows 4,000 requests and 2,000,000 tokens a minute (the card's "Requests per minute limit" and "Tokens per minute limit"): the simulator applies them to every Claude API card (the Inspector shows them, read-only). A Worker keeps its slot for the OCR call and the model call.

The time measured runs from the upload until the fields are saved. When a Worker fails on a document, the Queue tries it again after 1 s, then 2 s, 4 s and so on, doubling up to 32 s between tries, up to its "Maximum retries". A document that fails every retry goes to a Dead-Letter Queue if one is wired to the Queue; otherwise it is lost. A damaged document belongs in the Dead-Letter Queue. A readable document there is a claim nobody processed, so the judge counts it. Until a document is saved or dead-lettered it isn't done, and it counts as late.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: 6 readable documents a second for two minutes.

Two more tests are hidden, and you see only their names: **A partner's scanner sends damaged files** and **The OCR service is down for 30 s**. Your design has to pass all three.
