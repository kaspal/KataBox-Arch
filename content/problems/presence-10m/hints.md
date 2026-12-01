## 1

Ten million connections that almost never carry a message: what runs out first on a gateway, its message rate or its memory? And when one gateway restarts, where do its users go, and how fast can the others let them in?

## 2

An idle connection still holds about 20 KB, so a gateway's memory sets how many it can hold, as much as its connection limit does. Leave room to lose a whole gateway card. Then look at the reconnects: the survivors accept only so many new connections a second. If the dropped users all retry in the same instant, almost all are refused, and they retry together again a second later. Spread them out over a window wide enough that the survivors can keep up: dropped users ÷ window ≤ the survivors' accept rate.

## 3

Use 5 Phoenix WebSocket Gateway cards of 3 instances, each with Memory at 32 GB (1,000,000 connections per instance): 15,000,000 slots, and 12,000,000 with a card gone. Losing a card drops 2,000,000 users, and the 12 instances left accept 2,000 a second each, 24,000 in all, so set the Client's Reconnect jitter to 120 s (about 16,700 a second). Behind them: 2 Go App Servers, a Redis store, a NATS topic and 3 Celery notifier instances with a concurrency of 32.
