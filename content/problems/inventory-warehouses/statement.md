# Inventory Across Warehouses

## The product

You run the stock service of an online shop that ships from 5 warehouses. The shop sells 200,000 products, and the stock of each product is counted separately in each warehouse: 1 million stock records. Every product page shows the stock ("only 3 left, ships tomorrow"), and a count a few seconds old is fine there. Placing an order reserves one unit at a warehouse, and that must be exact: a unit can be sold only once. If two orders both see the last unit and both take it, one customer gets a "sorry, we oversold" email a day later. That must never happen.

A few products get most of the attention. When a hot product launches, its page is opened over and over, and its last units go within seconds.

## What you must meet

| Goal | Target |
| --- | --- |
| Peak traffic | 3,000 requests/s |
| p95 latency | 100 ms or less |
| Availability | 99.9% or more |
| Errors | 1% or less |
| Budget | $1,800 per month |

## The traffic

Shoppers' requests reach your App Servers, through an edge if you want one. The stock records live in a NoSQL table. A NoSQL table spreads its records over partitions, and each record always lives on the same partition.

- **Show stock on a product page** (90%). An App Server reads the stock record from the NoSQL table, through a cache if you add one (cache-aside). Page views are very uneven: a few hot products get a large share of them (a Zipf popularity of 1.2 over the 1 million records).
- **Reserve stock for an order** (10%). An App Server reads the stock record, then writes it back with one unit less. Orders are spread more evenly than page views, because an order takes stock from the warehouse nearest to the customer (a Zipf popularity of 0.8). But 20% of the orders are for one hot product, and they race for its stock at the 5 warehouses. If two orders both read the same count before either writes, both succeed and the unit is sold twice. The simulator counts that as a conflict.

## The tests

One test is visible. You can run it as often as you like:

- **A normal day**: the traffic above, at peak.

Two more tests are hidden, and you see only their names: **A sneaker drop** and **The last units of a hot item**. Your design has to pass all three.
