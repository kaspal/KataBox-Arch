# ADR 0025: Simulator accuracy pass (0.5.0)

- Status: accepted (Part S, 2026-12-05)

## Context
Authoring 170 problems found simulator quirks that each make a shipped result less true (recorded in the 0.4.0
report). Fixing them moves results, so they wait for one release that moves them on purpose: each fix is one commit
with tests and a line-by-line diff report (`.handoff/sim-accuracy-diff.md`), and the content it breaks is re-tuned
in the same pass. A fix that would break more than 25 references beyond an honest re-tune is reverted and recorded.

## Decisions

### S1 · Stale reads in sampled runs
A sampled run (above `sample_cap`, 5,000 requests/s by default) simulates a share `s` of the requests, each standing
for `1/s`. Stale reads come from a key's write history: a cache-aside hit is stale if the key was written after the
fill; a replica read is stale if the key was written within the replication lag. Sampling thins that history too, so
stale reads were under-counted (about 3× on API Key Service at 15k requests/s), and problems that limit them kept
wide margins or, as API Key Service did, a TTL tuned against the full run.

- **Decision:** a test that limits stale reads (its pass criteria have `stale_rate`) runs unsampled
  (`ka_judge::options_for`). The count is then exact. Every path that judges or replays a judged test uses it (the
  judge, `run_test`, Results replays and frame exports); the A1 accuracy check compares stale rates too (within 10%,
  or 0.1 percentage points).
- **Tried first, not kept:** an analytic estimate of the left-out writes (a Poisson rate per key over the read's
  window, drawn from its own random stream). It over-counted wherever writes also refresh the cache (write-through,
  invalidation): a left-out write would have refilled the cache too, and modelling that per design is not clean.
- **Cost:** seven problems limit stale reads. Their tests run unsampled (timings in the diff report).
- **Not covered:** a sandbox run or a test without a stale limit still shows the sampled (low) stale rate.

### S2 · A key picks its partition alone
A partitioned or sharded store (NoSQL `partitions`; SQL, search and vector `shards`) gives each lane its own
servers and queue, and a key always lands in the same lane. The lane was picked by hashing the key together with the
request type, so the reads and the writes of one hot key took two different lanes: the hot key had twice the room it
has in the real system, where the partition key alone routes a request.

- **Decision:** the lane is `mix(key) % lanes`. A key read and written by different request types queues on one
  partition.
- **Test:** `s2_one_key_lands_on_one_partition_whatever_its_request_type` (ka-sim): one key at 1,500/s on four
  60 ms shards keeps one shard busy whether it comes as one request type or as reads plus writes (before: a second
  shard took the writes).
- **Effect:** only designs whose request types share a key space on a multi-lane store, and only where one key is
  hot enough to fill a lane (diff report).
