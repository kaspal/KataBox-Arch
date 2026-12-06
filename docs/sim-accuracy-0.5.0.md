# Simulator accuracy pass (0.5.0): what moved and why

The changes are decided in [ADR 0025](adr/0025-simulator-accuracy-pass.md). This report lists, fix by fix, which
shipped figures moved and why the new ones are truer. File names such as `s4c-validate.txt` are the run logs kept
with the release work (not in the repository).

Branch `feat/sim-accuracy` (worktree `..\katabox-arch-s`). One section per fix: what changed in the engine or judge,
which shipped lines moved, by how much, and why the new number is the more correct one. Baselines (0.4.1 content,
before any fix): `m8-guard/after-q1.txt` (`validate --run --verbose`), `m8-guard/s0-seeds-chunk-*.txt` (20 seeds,
every problem, twist and outage replay), `s0-gameday.txt`, `s0-story.txt`, `s0-sample-seeds.txt`,
`s0-concept-seeds.txt`.

## S1 · Stale reads in sampled runs (ADR 0025)
**Change:** a test whose pass criteria limit `stale_rate` runs unsampled (`ka_judge::options_for`), in the judge,
Results replays and frame exports. A first attempt, an analytic estimate of the writes sampling leaves out, was
dropped: it over-counted wherever a write also refreshes the cache (de-realtime-inventory's reference: 0.19% sampled
against 0.002% full).

**A1 on the seven problems that limit stale reads** (sampled vs full, before → after):

| Design · test | Before: sampled / full | After |
| --- | --- | --- |
| api-key-service reference · leak | 1.05% / 3.69% (0.3.0, TTL 30 s); 0.84% full with TTL 2 s | exact (full) |
| de-realtime-inventory reference · sale | 0.048% (full) | exact |
| region-outage reference · region-split | 6.10% (full) | exact |
| election-night, feature-flags, package-registry, read-heavy-wiki | already unsampled at their traffic | unchanged |

**Lines that moved** (`validate --run`): the seven problems' references and naives keep their verdicts and costs.
Their p95 and stale figures are now the full run's.

**Re-tuned** (they passed only because sampling under-counted):
- api-key-service · twist "A bigger leak" (revocations ×60): stale 5.34% against a 3% limit with the reference's
  2 s TTL. The twist reference now uses a 1 s TTL (the minimum).
- region-outage · twist "Ten times the traffic": the split left 21.5% of reads stale against the base's 10%. That is
  real: at ten times the updates, the cut-off primary writes more of the hot keys during the 20 s split, and no
  design that keeps serving reads in the other Regions avoids it (Aurora's 20 ms lag still leaves 17.8%). The twist
  now carries its own tests, with the split allowing 30% stale reads, and its brief says why (EN/ES).

**Seeds:** api-key-service 20/20 on every test, both twists 20/20 (worst 63%); region-outage 20/20 (worst 62%,
naive fails 20/20 on its hidden tests).

## S2 · A key picks its partition alone (ADR 0025)
**Change:** a store's lane (NoSQL partition; SQL, search or vector shard) is `mix(key) % lanes`, no longer
`mix(key ^ type << 48) % lanes`. A key read by one request type and written by another queues on one partition.

**Lines that moved** (`m8-guard/s1-validate.txt` → `s2-validate.txt`, problems only): 14 lines in 9 problems, **no
verdict, score or cost**. Only figures on tests where one key is hot enough to fill its partition:

| Problem | Line | Before → after |
| --- | --- | --- |
| ad-budget-pacing | naive big-launch errors | 7.73% → 8.50% |
| audit-log | naive burst p95 | 786 → 802 ms |
| celebrity-likes | naive celebrity p95 | 23.2 → 22.3 s |
| comments | naive viral p95 | 62 → 122 ms (errors 3.64% → 3.15%) |
| inventory-warehouses | naive last-units errors | 0.10% → 0.32% |
| log-search | reference bad-deploy p95 | 89.0 → 92.6 ms |
| marketplace-search | naive hot-query p95 | 3.8 → 13.3 s |
| polls-voting | reference vote-now errors | 0.069% → 0.053% |
| web-search | reference trending errors | 0.029% → 0.000% |

Why the new numbers are the truer ones: the hot key's reads and writes now share its one partition, as a partition
key routes them in DynamoDB, Cassandra or a sharded PostgreSQL. Where the moves go both ways it is because every key
now hashes to a different lane than before (a different set of keys shares the hot key's lane).

**Re-tuned:** nothing.

**Seeds** (`m8-guard/s2-seeds.txt`, the nine problems): references and twists 20/20; naives fail their hidden
tests as before.

## S3 · A CDN fills when the origin answers; edge copies can be stale (ADR 0025)
**Change:** the edge keeps a copy when the origin's answer comes back, not at the miss; concurrent misses for one
object all go to the origin unless the CDN has the new `stampede_guard` (request collapsing); a CDN hit is one read,
stale if the object was written after the fill.

**Lines that moved** (`s2-validate.txt` → `s3-validate.txt`, problems only, 0.4.1 content): 33 lines. Verdicts that
changed: **3 references** (election-night, package-registry, read-heavy-wiki) and **2 twist references**
(container-registry · ten-x, de-geo-tiles · two-minutes). Under the 25-reference hard stop.

| Design · test | Before → after | Why |
| --- | --- | --- |
| read-heavy-wiki reference · normal / breaking / edit-rush | stale not counted → 21.8% / 65.9% / 59% | the famous articles are edited every second; an hour-long edge copy is behind |
| election-night reference · normal / polls-close | stale 0.08% → 15.3% / 33.9%; polls-close errors 0 → 14.6% | 5 s edge copies of pages whose counts change every second; at the spike, every expired page sends a herd to the Results service |
| package-registry reference · release-day | 0.03% → 16.7% stale | publishes write key numbers that tarball downloads also use (a modelling collision, below) |
| container-registry · ten-x · deploy-storm | errors 0 → 0.15% | a herd of misses for new layers reaches the registry |
| de-geo-tiles · two-minutes · slow-bucket | p95 under → 316 ms | misses for fresh tiles queue on the slow bucket together |

**Re-tuned** (S3 follow-up commit, ADR 0025 "Follow-up"):
- **Bounded staleness** (`stale_after_s`): election-night's statement already set the rule ("at most 5 seconds
  older than the counts"), and the wiki's says an edge copy shows an old page only briefly. Both problems now set
  `stale_after_s = 5`; the wiki's CDN TTL goes from an hour to 5 s, so its copies never break the bound.
  Statements EN/ES now say copies at the CDN count.
- **Immutable reads:** package-registry's downloads are `immutable` (a published tarball never changes), so a publish
  of package 7 no longer marks tarball 7's edge copy stale. Reference 0.01% stale on release day; the naive's
  cache-aside lists still fail it (7.9%).
- **`stampede_guard`** on the CDN of every reference and twist of election-night, read-heavy-wiki,
  container-registry and de-geo-tiles: real CDNs collapse concurrent misses when told to (an origin shield), and
  these are the designs whose origin can't take a herd.

**Measured after the follow-up** (with S4's billing): election-night reference Accepted ($2,049), container-registry
Accepted, package-registry Accepted (naive still fails release-day); read-heavy-wiki and de-geo-tiles now pass their
SLOs and fail only on budget, which is S4's egress (below).

## S4 · Billing gaps (ADR 0025)
**Change:** four prices the model left out. A client's direct PUT into object storage bills as a write ($5.00 not
$0.40 per million on S3); a Temporal scheduler bills each run it starts ($50 per million); SQL `concurrency` above
the flavour's default multiplies the instance price; and a new `gb_out` meter bills transfer to clients at the card
a request reaches first (CDN or a bucket read directly), for read responses only (`value_kb`). Prices and sources in
`docs/calibration.md` (nine rows).

**Tried and reverted:** egress on every server kind ($0.09/GB on load balancers, gateways, App Servers, functions…)
put **38 references** over budget, past the 25-reference hard stop. Reverted the same hour; servers still pay no
transfer (ADR "not covered").

**Lines that moved** (`s3-validate.txt` → `s4c-validate.txt`, problems only, with the S3 follow-up content):
16 references changed cost; 3 changed verdict (over budget), plus the 2 S3 recoveries.

| Problem | Reference before → after | What added it |
| --- | --- | --- |
| read-heavy-wiki | $11,017 → $52,050 | 48 KB pages at 4,000/s through CloudFront (~$41k of transfer) |
| de-geo-tiles | $2,259 → $4,385 | 20 KB tiles at 500/s through CloudFront |
| file-transfer-links | $1,210 → $2,489 | direct part uploads at the PUT price |
| avatar-service | $18,453 → $19,723 | CDN transfer |
| live-streaming | $13,801 → $14,818 | CDN transfer |
| video-streaming | $12,515 → $13,361 | CDN transfer |
| game-asset-downloads | $8,492 → $9,133 | CDN transfer |
| maps-eta | $8,418 → $9,015 | CDN transfer |
| flash-sale | $7,043 → $7,427 | CDN transfer |
| qr-codes | $5,885 → $6,309 | CDN transfer |
| static-site-cdn | $4,318 → $4,636 | CDN transfer |
| package-registry | $3,307 → $3,519 | CDN transfer (now Accepted after the S3 follow-up) |
| container-registry | $2,558 → $2,683 | CDN transfer |
| election-night | $1,944 → $2,049 | CDN transfer (now Accepted after the S3 follow-up) |
| status-page | $1,218 → $1,304 | CDN transfer |
| ai-faq-widget | $24,930 → $24,970 | CDN transfer (a small script) |

No SQL design moved: no shipped reference raises `concurrency` above its default.

**Re-tuned:**
- **Budgets at the old headroom** (budget ÷ old reference cost kept): read-heavy-wiki $14,000 → $66,000, de-geo-tiles
  $2,900 → $5,650, file-transfer-links $1,600 → $3,300. Statements EN/ES updated. The lesson of each problem is
  unchanged; the bill now includes the bytes. (Cloudflare's unmetered CDN would have kept the wiki near its old
  bill, but swapping the reference's CDN would have rewritten the editorial's story; recorded as a Decision.)
- **file-transfer-links challenge ratio 0.75 → 0.8**: its R2 proof pays the PUT price too, so it is now 79% of
  the reference ($1,962), not 72%.
- **Temporal schedulers → Kubernetes CronJob** in six cost-challenge proofs (calendar-reminders, newsletter-50m,
  uptime-checker, de-nightly-etl and its half-budget twist, de-reverse-etl): each run now bills $50 per million, and
  a once-a-minute fan-out of thousands of runs made them miss their ratio; a CronJob is the cheap, honest choice.
- Editorials EN/ES of the 16 movers: costs and card breakdowns re-measured.

**Editorials (commit `be51c72`):** 46 files in the 16 movers, EN/ES. Figures for alternative designs that couldn't
be re-measured were dropped, not guessed: ai-faq-widget S3-direct $24,637; de-geo-tiles salting-without-CDN $1,446
and 10 nodes $3,128; election-night cheapest $1,664 (86%); live-streaming, maps-eta and qr-codes "98%";
package-registry no-CDN $1,661; status-page CDN-on-naive $1,488; read-heavy-wiki replicas' 17.6% stale (under the
5 s bound that lag no longer counts). **Left for a re-measure** (flagged in the report): election-night's TTL-1 s
figures, package-registry's TTL-variant stale percentages, read-heavy-wiki's replicas 10.3% errors.

## S5 · Worker caps and the latency range (ADR 0025)
**Change:** a Background Worker's Service time may run to an hour and its fleet to 512 instances (request servers
keep 10 s and 64). The latency histogram, whose top bucket was ~66 s, now spans ~2 hours.

**Lines that moved** (`s4c-validate.txt` → `s5-validate.txt`): only figures that were pinned at **66,352.3 ms**, in
15 problems; **no verdict, score or cost**. Every other figure is byte-identical (the buckets under 66 s didn't
change). One reference figure: ai-code-review-bot · tier-cut 66,352 → 69,033 ms (Accepted before and after; its
limit is higher). The rest are naive designs on the hidden test they fail, e.g. logs-pipeline · rebalance 66 →
125 s, ci-build-farm · morning 66 → 240 s, collab-whiteboard · workshop 66 → 149 s, ai-rag-live-data ·
price-import 66 → 116 s, de-retention-policies · retention-run 66 → 109 s.

Why the new numbers are the truer ones: a p95 of 66,352 ms meant "at least 66 s"; it is now the age the waiting work
really reached.

**Re-tuned:** nothing (no shipped design raises a worker past the old caps). Editorials that quoted "about 66 s"
re-measured (EN/ES), or say "over a minute" for designs the text describes but doesn't ship.

**Seeds after S3/S4** (`m8-guard/s4-seeds.txt`, the six re-tuned problems, 20 seeds): every reference and naive as
required; every twist 20/20 **except de-geo-tiles · eu-only: 19/20** (seed 11, slow-bucket p95 254 ms against 250).
At 0.4.1 the twist's worst was 7%; since S3 a CDN miss waits for the slow bucket (and so do the guarded waiters
behind it), so the base reference's slow-bucket worst rose to 55% and this twist's to 102%. Not re-tuned: a TTL past
600 s passes (tested at 1,800 s, worst 58%) but breaks the statement's 10-minute render, and a looser p95 would
weaken the "a CDN hides a slow bucket" lesson. **Flagged for the maintainer.**

**Found by the release's 20-seed run over everything** (`m8-guard/r050-*`): live-streaming · origin-down held
9/20 since S3 (raid errors 0.100–0.109% against 0.1%). Validate's seed 0 passed, so the S3 guard didn't show it.
Since S3 a CDN miss fills only from the origin's answer, so while the bucket is down every segment nobody fetched
before fails, and no card in the route can avoid that. The twist now allows 99.8% availability and says why in its
brief (EN/ES), as other outage twists do: 20/20, worst 54%.

region-outage · eu-only held 19/20 since S1: judged unsampled, its split's stale reads with three EU Regions land
between 7% and 10.6% over 20 seeds, and seed 13 passed the base's 10%. The twist now has its own tests, the base's
with a split limit of 12%, and its brief (EN/ES) says so: 20/20, worst 88%.

## S6 · Request batching; three gaps recorded (ADR 0025)
**Change:** a Background Worker can group its object-storage writes (`batch_items`, `batch_wait_ms`): one PUT per
batch, and each result waits a uniform share of the flush bound. Default 1 (off), its own random stream.
**Lines that moved:** none expected (`s6-validate.txt` against `s5-validate.txt`, below). Idempotency keys and
duplicate submits, per-customer isolation at providers and in-memory sticky sessions are recorded as not modelled,
with the reason for each (ADR S6). Editorials: logs-pipeline and image-thumbnails now say where batching cuts the PUT
bill (the maintainer's M7b note).

## S7 · Authoring tools (ADR 0025)
No simulation change. `seeds` now reports the closest limit of any kind: the first runs already showed what it
was hiding, e.g. de-geo-tiles' reference at 52–77% of its **job deadline** where the old p95/errors-only figure
read 6%. `--problems` loads only those folders (`seeds`, `try`, `challenge`); `try` prints per-lane busy.
