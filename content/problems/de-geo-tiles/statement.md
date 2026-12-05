# Geo Tiles Pipeline

## The product

A navigation app draws live traffic on its map: roads coloured by how fast cars move on them. The colours come as map tiles, small square images, one per piece of the map at each zoom level. Every 10 minutes a Batch Compute job renders the traffic layer again from the latest speed readings and writes the new tiles to an Object Storage bucket (Amazon S3). The map apps fetch the tiles they need as users pan and zoom.

The render splits the map into 1,000 cells, one task per cell. Cells are not equal: a cell is as much work as the roads in it, and a dense city has far more roads than farmland. The densest city's cell is about 13% of the whole render.

## What you must meet

| Goal | Target |
| --- | --- |
| Tile traffic | 500 tile loads/s |
| p95 latency (a tile load) | 250 ms or less |
| Render | 2,700 executor-seconds in 1,000 skewed tasks, starting at 0 s |
| Render deadline | the new tiles are all written within 300 s of the render's start |
| Availability | 99.9% or more |
| Errors | 0.1% or less |
| Budget | $5,650 per month |

## The traffic

- **A map app loads a traffic tile** (all the requests). The request may pass a CDN and reads one tile (about 20 KB) from Object Storage. The map has about 200,000 tiles in use, and their popularity is very uneven: city centres at common zoom levels are loaded all the time, remote areas rarely. Tiles change with every render, so a CDN may keep a tile for at most one render interval: keep its TTL at 600 s or less.
- **Render the traffic layer's tiles** (a job). It starts at 0 s and splits into 1,000 tasks, one per cell. The densest cell is about 360 executor-seconds of work, the next one about half that, and most cells take under 2 s. Each task waits for a free executor, holds it for its work (each run varies a little, up to about 1.5 times at worst, plus the task overhead), then writes its tiles to Object Storage. The job finishes when its last task does.

A Batch Compute node has 4 vCPUs, so keep "Executors per node" at 4: the number of nodes is what you size. One task runs on one executor: more executors never make a single task shorter. "Salting (split hot tasks)" splits each of the biggest 1% of tasks into that many equal pieces that run on different executors.

A Batch Compute node costs $175 a month. A CDN costs $1 per million requests and $0.085 per GB it sends to clients; Object Storage $0.40 per million reads and $0.09 per GB read directly by clients. Prices are the registry's teaching prices.

## The tests

Each test runs one render while the map apps load tiles.

One test is visible. You can run it as often as you like:

- **A regular render, with map traffic**: the traffic above.

One more test is hidden, and you see only its name: **The tile bucket is slow: every read takes 300 ms longer**. Your design has to pass both.
