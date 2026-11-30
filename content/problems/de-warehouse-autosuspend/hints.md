## 1

Work out the scan demand in a wave. 6 queries a second, 0.2 GB each, and half of them answered by the Result cache: how many GB a second must the warehouse scan? Now at month-end, 3.5 times that. How many instances does that take, if one scans 1 GB/s?

## 2

You need the same number of instances whichever product you pick, so compare what each one bills for the half hour. Redshift and ClickHouse bill every minute of it. Snowflake bills only the minutes it works, plus its Auto-suspend delay after each wave. The waves fill one minute out of fifteen.

## 3

A Client (6 requests/s) calls 2 Go App Servers wired with Query to a Snowflake Data Warehouse with 3 instances. Keep Auto-suspend after at its default of 60 s, and every other warehouse setting at its default.
