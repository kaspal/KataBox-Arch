## 1

Each position replaces the one before it, and nobody ever reads an old one. Does that data need a database built to keep every write safe for years? And what happens to your App Servers while each write waits on that database?

## 2

An App Server keeps its slot until its write answers. A database write takes milliseconds; a write into memory takes a few microseconds. When the writes double on a rainy night, the slow store ties up every slot. Keep the latest position in an in-memory store, overwritten in place, and read it from there too. The WebSocket gateways already have room for every customer: check the numbers.

## 3

Put an AWS ALB in front of 4 Go App Servers that write each position into a Redis Cache used as a store (0.5 GB is plenty) and read it from there when a customer opens the screen. Send the customers' WebSocket connections through the same ALB to one Socket.IO WebSocket Gateway card with its default settings (2 instances). No SQL database is needed.
