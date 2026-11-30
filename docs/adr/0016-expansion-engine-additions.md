# ADR 0016: Engine additions for the problem expansion (P0)

- Status: accepted (P0, 2026-11-30)

## Context
The expansion adds 85 problems (Core Sets 4–6, AI Set 2, DE Set 2). Before writing them, P0 audited each against the
simulator (`.handoff/p0-audit.md` in the hand-back). The candidates named in the plan were: a workflow-engine kind,
spot-GPU preemption, waiting-room tokens, SFU media fan-out, consistent-hashing rebalancing and a schema registry.

Most are already modelled:
- **Workflows:** Temporal is a Scheduler and a Worker flavour; durable steps are queue hand-offs with retries.
- **Spot preemption:** Batch `spot_share`, chaos `spot` and `checkpoint` (S4, H3).
- **SFU fan-out:** the Media Server's `mode = sfu` (M8).
- **Waiting rooms:** a queue in front of the checkout, drained by admission workers at what the store can take, with
  the buyer's wait measured at completion. A token check adds nothing the verdict can see.

Two lessons can't be taught yet: rebalancing a cache cluster, and a producer's incompatible schema change. A GPU
training product is also missing from the Batch kind.

## Decision
Every addition is opt-in: its default is the behaviour before, and its events run only in scenarios that use it.
Goldens and every shipped verdict are unchanged (the guard is byte-identical).

- **Cache nodes and hashing.** Cache cards gain `nodes` (default 1; `memory_gb` stays the total) and `hashing`
  (`modulo`, the default, or `consistent`). Chaos `cache_nodes { id|kind…, at, nodes, for }` changes the node count
  (a node added, or one lost and not replaced), and `for` restores it.
  - The keys that now belong to another node miss once. That share is `1 − 1/max(old, new)` for `modulo` and
    `|new − old| / max(old, new)` for `consistent`: for 8 → 9 nodes, about 8/9 against 1/9.
  - Which keys moved comes from a fixed hash of the key and the event, not a random draw, so runs keep their draws.
    Tracked keys lose their fill; colder keys count as unrequested since the change (like a flush, for them only). A
    flush clears the record.
  - Simplification: capacity doesn't change with the node count, as if a lost node were replaced empty.
- **Schema changes.** Chaos `schema_change { id|kind…, at, share = 1, for }`: the selected services publish `share` of
  their messages in a schema the consumers can't read, until `for` (the rollback).
  - Such a message fails at every consumer attempt, like `poison_share`. On a queue it is retried and then
    dead-lettered or lost.
  - On a stream it **stops its partition**: it keeps the partition's in-flight slot and is never skipped, so the
    records behind it wait. It counts as unfinished at the end, at its age. A consumer can't skip a record it can't
    deserialize. This is the lesson: one bad record stalls a pipeline while the producer sees nothing wrong.
  - Queues and streams gain `schema_check` (a schema registry checked at publish). An incompatible message is refused
    at publish, counted as the broker's drop and as the publishing request's error, so the bad deploy shows at once
    where it was made.
  - The draw for `share < 1` uses the S8 stream, only while a change is live.
- **SageMaker Training** (`sagemaker_training`), a Batch flavour for GPU training: one executor (GPU) per instance
  by default, priced as an ml.g5.xlarge ($1.41/h, `docs/calibration.md`). Spot executors bill at the kind's spot
  price, and `spot` and `checkpoint` work as for Spark.

- **Races on cache writes (a fix found in P1).**
  - A write to a cache used as a store (`cache:write`: a seat hold, a counter) on a `contended` key is now checked
    for races like a datastore write. The Cache card's `conditional_writes` (M9, `SET NX`) makes it atomic.
  - Before, the check ran only for datastore writes, so a cache's `conditional_writes` did nothing, contrary to its
    description.
  - No shipped problem routes a contended request through a cache write, and the guard is unchanged.

- **GPU work (found in P4).** A job may set `gpu = true` (model training). On a Batch card that isn't a GPU flavour
  (today only SageMaker Training is one), each task takes `CPU_FOR_GPU_SLOWDOWN` (30) times as long, a modelling choice.
  - Before, Batch work was counted in executor-seconds whatever the flavour, so a cheap Spark cluster could pass a
    training problem at a few percent of the cost.
  - The flag defaults to off, and the guard is unchanged.

New component kinds would need stage icons, Guide entries and concept cards. None was needed, so the stage set is
unchanged.

## Consequences
- Tests:
  - `crates/ka-sim/tests/p0.rs` checks each lesson, determinism, and that each prop changes nothing without its
    event.
  - Two release gate checks (100 identical runs; the lessons hold on 100 of 100 seeds) are in the same file:
    `cargo test -p ka-sim --release --test p0 -- --ignored`.
- The Guide's Cache, Queue, Stream and Batch entries describe the new props and flavour. The props have names in
  the three UI languages.
- Problems that need a node count change or a schema change use the chaos events above. Authors set `hashing`
  and `schema_check` in reference designs only where the editorial explains them.
