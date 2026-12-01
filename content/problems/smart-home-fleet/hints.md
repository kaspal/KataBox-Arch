## 1

Two different things can go wrong here. When a broker node restarts, where do its devices go, and how fast can the others let them in? And when a device takes seconds to acknowledge a command, who is waiting for it?

## 2

A broker card is what restarts, so its size is the size of the storm: every device on it reconnects at once unless the devices spread their retries out. The others accept 10,000 new connections a second per instance; spread the reconnects over a window long enough for that, and keep room for a whole card's devices. For commands, record the command, answer the phone, and let a queue and workers wait for the device: a worker slot that waits on an acknowledgement is cheap, an API slot that the phone is waiting on is not.

## 3

Use 5 EMQX broker cards of 1 instance each (5,000,000 slots; 4,000,000 with a card down) and set the Devices client's Reconnect jitter to 30 s: 600,000 devices over 30 s is 20,000 a second, half of what 4 instances accept. Readings go to a Go ingest service and InfluxDB. Commands: an AWS ALB, a Go Command API that writes PostgreSQL and publishes to a RabbitMQ queue, and Celery dispatchers (4 instances, concurrency 64) that call the devices and mark the command delivered.
