# Smart-Home Fleet

## The product

You run the cloud behind a brand of smart-home devices: plugs, thermostats, lights and door sensors. 3,000,000 of them are online in the evening. Each one keeps an MQTT connection to your brokers, which is how your platform reaches it, and reports its readings (power, temperature, door open or shut) to your platform every few minutes. The readings go into a time-series database, where the app draws its charts.

People also control their devices from a phone app: turn on the lights, set the heating. A command is recorded in a database and sent to the device, which acknowledges it (MQTT QoS 1); then the command is marked as delivered. A command that never arrives, or a phone that waits seconds for an answer, is what users complain about. And when a broker node restarts for an upgrade, the devices on it must find their way back without knocking over the others.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 6,000 requests/s and 3,000,000 connected devices |
| p95 latency | 500 ms or less |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Connected devices | 95% or more in every second |
| Lost or dead-lettered commands | none |
| Budget | $1,900 per month |

## The traffic

There are three request types:

- **Devices online**. 3,000,000 devices hold an MQTT connection to an IoT broker. They are all connected from the start. An EMQX instance holds up to 1,000,000 connections and accepts up to 10,000 new ones a second. A refused connection counts as an error, and the device tries again after its reconnect backoff (1 s by default). The brokers also carry about 600 messages a second down to the devices.
- **Send a reading** (90% of the requests, 5,400 a second). Through optional edge cards to a telemetry ingest service, an App Server, which writes it to a time-series database.
- **Send a command to a device** (10%, 600 a second). From the phone app through optional edge cards to the Command API, an App Server, which records the command in a SQL database. Then the command is sent to the device and the device's acknowledgement is awaited, and the command is marked as delivered in the database. The API may hand the delivery to a broker and a worker after recording the command, or do it itself. Latency is measured until the command is marked as delivered.

The round trip to a device and back, with its acknowledgement, takes about 120 ms at the median and up to about 800 ms (a home network is slow and varied). It is the outside call `devices` in the routes.

## The tests

One test is visible. You can run it as often as you like:

- **A normal evening**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A broker node restarts for an upgrade** and **Home networks slow down**. Your design has to pass all three.
