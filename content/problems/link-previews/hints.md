## 1

Each fetch holds an App Server slot until the site answers. How many slots are busy at once if every post fetches its site, and what happens to that number when the sites take 4 seconds instead of 200 ms?

## 2

Two separate fixes. Most posts are links someone already posted, so keep the previews you fetched and answer from them: far fewer fetches leave your servers. And since a preview is optional, don't wait long for one: an App Server that gives up on a slow site frees its slot and shows the message with a plain link.

## 3

Put an AWS ALB in front of 4 Go App Servers with a call timeout of 600 ms. Read previews from a Redis Cache (2 GB) with a TTL of 3,600 s.
