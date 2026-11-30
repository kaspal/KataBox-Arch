## 1

60,000 connections fit on one gateway instance. So what is the gateways' real work: holding connections, or sending updates? And what happens to that work when more people join the same board?

## 2

Each update goes to everyone else on the board. With n people on a board, each person receives n − 1 updates a second, and the board as a whole costs n × (n − 1) messages a second. A workshop that puts 13 people on a board instead of 4 makes every connection receive 12 updates a second instead of 3: four times the messages, with the same number of people. Size the gateways' message rate for that, with room to spare.

## 3

Put 3 Socket.IO gateway cards of 7 instances behind an AWS NLB: 21 instances send up to 1,050,000 messages a second. Send the requests over the same load balancer to a Go Board service, which saves strokes in PostgreSQL and publishes them on a Redis Pub/Sub, consumed by a Go relay service.
