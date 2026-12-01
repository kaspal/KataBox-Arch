# Email Verification

## The product

You run sign-up for a new app. A person types an email address and a password, your service creates the account, saves a verification token and sends an email with a link. The person clicks the link and the account is verified. The email may take a little while: a few seconds on a normal day, up to a minute on a very busy one. A sign-up that fails is not fine: that person is gone. Your email provider sends as many emails a day as you like, but at most 100 a second. Next month is launch day, and the marketing team expects twice the sign-ups for a while.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 100 requests/s |
| p95 latency | 10,000 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $900 per month |
| Lost messages | None |

## The traffic

- **Sign up and get a verification email** (60%). The request may pass a load balancer, reaches your App Servers, and they write the new account and its token to the data store. Then the email goes out through the email provider. If the App Server hands it to a queue, a Worker takes it from the queue and calls the provider. With no queue, the App Server calls the provider itself, and the answer waits for it. Latency is measured from the request until the provider accepts the email.
- **Click the link in the email** (40%). The request may pass a load balancer, reaches your App Servers, and they mark the account verified in the data store.

The email provider answers in about 200 ms at the median, with a slow tail that reaches 1,000 ms at the p99. It accepts at most 100 calls a second from you, and refuses a call over that limit at once.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

One more test is hidden, and you see only its name: **Launch day: twice the signups for a minute**. Your design has to pass both.
