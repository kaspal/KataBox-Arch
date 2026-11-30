# Calendar Reminders

## The product

You run the reminders for a calendar app. People add meetings, classes and calls, and ask to be reminded: at the start, or 5, 10 or 15 minutes before. A reminder is a push notification on the phone. It is useful only if it arrives on time: a "your meeting starts now" that shows up a minute later is worse than nothing.

Most meetings start on the hour. So most reminders are due at the same few minutes, and within those minutes, at the same second. Your clock does not care: it fires every reminder at its time, all at once.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 1,000 reminders/s |
| p95 delivery time | 30 s or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $1,100 per month |
| Lost reminders | None |

Delivery time is measured from the reminder's due time until the push provider has accepted it.

## The traffic

- **Send a reminder** (100%). A Scheduler (the reminder clock) publishes each due reminder to a broker. A Worker takes it, spends about 5 ms preparing the message, and calls the push provider. The Worker keeps its slot for the whole call.

The push provider answers in about 40 ms at the median, with a slow tail that reaches 300 ms at p99. It accepts at most 6,000 calls a second from your account. A call over the limit is refused (an HTTP 429): the Worker fails that message, and the broker tries it again later, up to its retry limit.

## The tests

One test is visible. You can run it as often as you like:

- **A quiet minute**: the traffic above, at peak, with nothing due on the hour.

One more test is hidden, and you see only its name: **The top of the hour**. Your design has to pass both.
