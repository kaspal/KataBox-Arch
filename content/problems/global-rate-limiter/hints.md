## 1

One limiter in one Region would see every call and count each key exactly, but half of the calls would cross the ocean to reach it. Two limiters, one per Region, keep calls local. What does each of them know about what the other one has let through?

## 2

Each limiter only sees its own Region's calls, so if both allow a key the full 500 a second, a key calling from both Regions gets 1,000. Give each Region a share of the global limit instead, so the shares add up to 500. Check the other side too: the largest customer's legitimate calls must still fit in each Region's share. Then decide what a limiter should do when its counter store is gone.

## 3

Put a Rate Limiter in each Region, in front of that Region's Lookup API, with a limit of 250 requests a second per key (half of 500, since traffic splits evenly) and On failure set to Open. The largest customer sends about 195 a second in each Region, under 250. Each Region needs only the default 2 Go App Server instances.
