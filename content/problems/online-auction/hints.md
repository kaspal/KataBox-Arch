## 1

In an auction's last seconds, everything happens at once: more page views, more bids on the same few items, and a new top bid to push to every watcher after each one. Which of these grows on a card you sized for a normal evening, and what decides which of two bids at the same moment wins?

## 2

Reading the top bid and then writing yours leaves a gap in which another bid reads the same top bid. The database has to compare and write in one step, so that a bid is stored only if it is still higher. And a WebSocket gateway sends only so many messages a second: when the close multiplies the new top bids, the gateways must keep up with the burst, not just hold the connections.

## 3

Put an AWS ALB in front of 6 Go App Servers, with a Redis Cache in front of PostgreSQL for the auction pages. On the PostgreSQL card, turn on "Conditional writes (check and set in one step)". Give the Socket.IO push gateway 9 instances: each sends 50,000 messages a second, and at the close the site pushes 300,000.
