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

### S3 · A CDN fills when the origin answers, and its hits can be stale
A CDN miss filled the edge at once, before the request reached the origin: every later request for the object hit,
even while the first was still on its way. That made every CDN collapse requests for free (a cold or expired object
cost the origin one request, however many came), and it filled the edge even when the origin failed. CDN hits were
never stale, however often the object changed.

- **Decision:** a miss marks the request; the edge keeps a copy when the origin's answer comes back
  (`record_response`), and only then. Until that answer, other misses for the object go to the origin too, unless
  the CDN has the new `stampede_guard` (request collapsing, an origin shield): then they wait for the first answer,
  and go to the origin themselves if it fails. A CDN hit counts as one read, stale if the object was written after
  the edge filled it (as a cache-aside hit is).
- **Tests:** `s3_a_cdn_fills_when_the_origin_answers_and_coalesces_only_with_a_guard` (a cold object behind a
  200 ms origin: dozens of misses reach it without the guard, one with it);
  `s3_cdn_hits_on_a_written_key_are_stale_reads`.
- **Effect:** designs whose CDN takes a burst of misses on cold or expiring objects send more to the origin; designs
  whose cached objects are also written count stale edge reads (diff report).
- **Follow-up, from the re-tune:** counting edge copies exposed two things the strict rule ("a read is stale if it
  misses any write") couldn't say. (1) **Bounded staleness:** Election Night's rule is "a page at most 5 seconds older
  than the counts", and a wiki page may lag an edit by a moment; under the strict rule no edge copy of a page edited
  every second is ever fresh. A problem may now set `stale_after_s`: a read is stale only if it misses a write made
  more than that long before it. It is exact: each write reaches a per-key "due" time `stale_after_s` later (one
  event per write, only when the bound is set), and cache, CDN and replica reads compare against it. 0 keeps the
  strict rule. (2) **Immutable data:** keys are shared across request types, so a publish of package 7 made the CDN's
  copy of tarball 7 look stale. A request type may set `immutable`: what it reads never changes once written, so no
  copy of it is stale. Tests: `s3_bounded_staleness_counts_only_writes_older_than_the_bound`, and the immutable case
  in `s3_cdn_hits_on_a_written_key_are_stale_reads`.

### S4 · Billing gaps
Four prices the simulator left out, each found while authoring a problem that leaned on it.

- **A client's direct PUT** (a presigned upload straight into object storage) was billed at the GET price, because
  only a write *call* counted as a write. An entry step that writes now bills as a write ($5.00 against $0.40 per
  million on S3).
- **A Temporal scheduler** ($50 per million actions) never billed the runs it started: a scheduler-sourced request
  begins at the scheduler without being served there. Each run it starts now counts one unit at its price. Cron,
  Airflow, Dagster and Kubernetes CronJobs keep their flat prices.
- **SQL `concurrency`** was free, so raising it was an escape from a hot-row lesson. Concurrent queries above the
  flavour's default need a bigger machine, so a SQL card is billed `concurrency ÷ default` times its instance price
  (per shard, as before); fewer slots cost the same. A cap would have refused designs the inspector allows; a price
  keeps them honest.
- **Egress** (a new usage meter, `gb_out`, $/GB): the card a client's request reaches first bills the bytes of each
  answered response, if its flavour prices transfer out. That is a CDN (hits, answered misses and coalesced waiters
  alike) or an object store read directly. A response's size is its type's `value_kb`; a type whose route writes
  answers with an acknowledgement and bills nothing. CloudFront $0.085, Fastly $0.12 (model), Akamai $0.05 (model),
  Cloudflare $0; S3 $0.09, Cloud Storage $0.12, Azure Blob $0.087, R2 and MinIO $0 (`docs/calibration.md`). Transfer
  from a bucket to a CDN or within a Region stays free, as on AWS.
- **Tried and reverted:** pricing egress at $0.09/GB on every server kind a client can reach (load balancers,
  gateways, WAFs, rate limiters, App Servers, microservices, functions) put **38 references** over budget, past the
  pass's 25-reference hard stop, and many of them couldn't be re-tuned honestly without rewriting the problem's
  budget story. It is left out, so a design that serves large responses through its own servers still pays no
  transfer (below).
- **Not covered:** egress from servers and load balancers, and transfer between Regions.
- **Tests:** four in `ka-sim/tests/billing.rs` (`s4_*`).

### S5 · Worker caps and the latency range
Background work was squeezed into request-server limits: a Background Worker's Service time stopped at 10 s and
its fleet at 64 instances, so problems about batch or media work had to scale time ("1 simulated second stands for
36 real seconds") to fit. And the latency histogram's top bucket was about 66 s, so any longer completion was
reported as 66,352 ms, however long it really took.

- A Background Worker's `service_ms` now goes up to 3,600,000 (an hour per task) and `instances` up to 512
  (`WORKER_MAX_SERVICE_MS`, `WORKER_MAX_INSTANCES` in `ka-core`). Request servers keep 10 s and 64: a request that
  takes longer is a design error the inspector should refuse. Defaults are unchanged, so no shipped design moves.
- The histogram now spans 1 µs to about 2 hours (1,150 buckets of 2%, from 910). Percentiles under 66 s are
  bit-for-bit the same; figures that were clipped at 66,352 ms now show their real value.
- **Not changed:** problems that already scale time keep doing so (their briefs explain it, and their tests are
  minutes long, not hours). A queue's visibility timeout (up to 12 h) already allowed hour-long tasks.
- **Tests:** `s5_a_worker_takes_an_hour_long_task_and_a_large_fleet_a_server_does_not` (`ka-core` validate) and
  `s5_a_two_minute_task_on_a_worker_completes_in_two_minutes` (`ka-sim/tests/additions.rs`).

### S6 · Older gaps: request batching modelled; three others recorded
Four gaps the backlog carried since M7b. Each was to be modelled only if it fits the engine cleanly.

- **Request batching (modelled).** A Background Worker has `batch_items` (1–1,000, default 1) and `batch_wait_ms`
  (default 1,000). Its writes to object storage share one PUT per batch, so the store bills `1 ÷ batch_items` of a
  write for each, and each result waits for its batch, a uniform share of `batch_wait_ms` (the flush bound; a real
  batch that fills sooner flushes sooner, so this is the upper end), holding its worker slot as a synchronous flush
  does. Only object storage: DynamoDB's and SQL's batch writes still bill per item, so there is nothing to save
  there. The wait draws from its own random stream, so a design that doesn't batch runs exactly as before. Default
  1 keeps every shipped design unchanged. The logs-pipeline and image-thumbnails editorials can now say that
  batching is how to cut the PUT bill (the maintainer's M7b note).
- **Idempotency keys and duplicate submits (not modelled).** Duplicates exist only where the engine creates them
  (stream-processor replay into sinks without `dedup`, S5 of M8). A client's double submit would need a second copy
  of a request that shares the first one's identity, a per-key "already applied" set at the store, and a pass
  criterion on duplicated effects; none of that fits the request model without a new outcome kind. Recorded for a
  later milestone.
- **Per-customer isolation at external providers (not modelled).** It needs a provider whose latency or failures
  differ by customer key, and workers with per-key queues or concurrency limits; the engine's externals are one
  pool with one latency curve and one rate limit. The closest honest substitute, a bulkhead per dependency (M8 S8),
  already exists.
- **In-memory sticky sessions (not modelled).** Key-hash load balancing pins a key to an instance (ADR 0006), but
  nothing records state on that instance, so killing it can't log anyone out. Modelling it means a session table per
  instance and a new failure ("session lost"); left out rather than approximated.
- **Tests:** `s6_a_worker_that_batches_its_archive_writes_pays_one_put_per_batch_and_waits_for_it`
  (`ka-sim/tests/billing.rs`).

### S7 · Authoring tools
- **`seeds` worst-% covers every limit.** It used to read only p95 and error limits, so a reference one seed away
  from a job deadline, a stale-read limit or a connected share looked safe. `ka_judge::limit_use` reads every limit
  the verdict checks (ceilings as measured ÷ limit; floors such as availability and connected share as the
  shortfall against the allowed one; a deadline as the slowest job ÷ the deadline; zero limits as 0 or infinity),
  and `seeds` prints the closest one with its kind, e.g. `worst 77% (job_deadline)`. The judged verdicts don't
  change: this is a read of the same run.
- **`--problems` loads only those folders** in `seeds`, `try` and `challenge`, so a draft elsewhere that doesn't
  load yet no longer blocks them. `validate` still loads every problem (samples, the Guide and unique numbers read
  the whole list).
- **`try` shows per-lane busy** for cards with partitions or shards (NoSQL, SQL/search/vector shards, streams):
  the busiest three, the mean and the idle count, from `Engine::lane_busy` through `ka_sim::simulate_with_lanes`.
  A hot key that fills one partition while the card's average looks idle is now visible while tuning. Not part of
  `RunResult`, so the app and `bindings.ts` are unchanged.
- **Tests:** `s7_every_limit_kind_reads_as_a_share_of_its_limit` (`ka-judge/tests/limit_use.rs`) and
  `s7_problems_only_loads_the_named_folders_and_ignores_a_broken_draft_elsewhere` (`ka-pack/tests/pack.rs`).
