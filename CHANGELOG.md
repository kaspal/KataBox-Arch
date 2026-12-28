# Changelog

All notable changes to KataBox Arch are recorded in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-27

What would a reviewer ask? After Submit, the app asks about your design what an experienced colleague would. The scores,
the verdicts, your runs and the `.kbarch` format are the same as in 1.0.1.

### Added
- **The Questions tab** in the results (ADR 0041). The app switches the parts of your design off, one at a time, in runs
  of its own, and asks about those that hurt: "You have one database. What happens when it dies?" A click plays exactly
  that run on your design. You can add a second one, or say that your hosting does it, that you accept the risk, or that
  you forgot. The answers are remembered for that design, and never change a score.
- **357 questions about the 170 problems:** what each one teaches or hides and no test shows. Written one by one and
  checked by a second reader, in English, Spanish and Brazilian Portuguese. Before you solve a problem you see the
  questions, but not the answers.
- **Strict mode** for 169 solved problems: every part is lost once, and the design still has to pass every test within
  the budget. A badge counts the problems that did.
- **Three new "Find the flaw" drills that begin with "Which one?":** pick the one part that can't be lost, see it
  switched off, and repair it. There are 13 drills now.
- `ka-pack losses` and `ka-pack strict` for problem authors, and the files `review.toml` and `strict.kbarch`
  (docs/problem-authoring.md).

### Changed
- `user.db` gains two tables, for the answers and for strict mode (migrations 0014 and 0015). Exports and backups are now
  `katabox-arch-export/v4`; older files can still be imported.

### Fixed
- An export that holds a solved twist can be imported again.
- Two outage replays, "Poison message" and "Unbounded queue", quoted waiting times that the simulator does not give.

## [1.0.1] - 2026-12-27

Corrected lessons. Nothing else about the app changes: the simulator, the judge, the scores, your data and the `.kbarch`
format are the same as in 1.0.0.

### Changed
- **The lessons, the practice and the growing systems** are taken from KataBox Mobile again (commit 77504b3), with what
  readers stumbled over corrected: numbers that did not add up, names that differed between text and picture, failures
  that no picture showed, and Spanish wording. All 905 stored runs repeat.
- "Systems with AI", "Data at work" and "Around the world" now come before "Whole designs", which puts them together.

### Fixed
- The shelf for failed messages showed three boxes whatever the text said. It shows one, or as many as the lesson says.

## [1.0.0] - 2026-12-26

A new look and 80 lessons. Every design in the app is now one living picture, in Iso and in 2D, and the app teaches
system design from the first request to three regions. The simulator, the judge, the scores and the `.kbarch` format
are the same as in 0.7.0.

### Added
- **80 lessons in 13 modules** (Learn › Lessons): a living picture that changes with every step, a question before the
  answer, a cheat sheet and a quiz. Every quoted number was measured by the simulator (906 stored runs, all repeated by
  `ka-pack lessons --check-runs`). A lesson's design opens in the Sandbox with its traffic (ADR 0040).
- **Practice:** 20 "Fix the incident", 20 "Find the weak point", 15 "Finish the design" and 13 quick checks. Every
  answer plays what it does, wrong ones too.
- **Grow a system:** 16 whole systems at five sizes on a slider.
- **Four decision guides:** replicas or shards, polling or an open connection, servers or functions, your own model or
  a hosted one.
- **The living diagram** (ADR 0037): one drawing of a system everywhere, in Iso and 2D. A ball is a request, a ring its
  answer, a cross a failure, a capsule a message.
- **Editing in Iso** as well as in 2D (ADR 0038), and a **check while you edit**: after each change the app tries a
  normal day and says what breaks first (ADR 0039).
- **"What if" during a run:** a part dies, slows down or is emptied, or the traffic triples.
- **Learn**, one page with your next lesson and everything that teaches; **Parts at work**, twelve parts in small
  moving pictures; and Progress as a **city**, with a building for each solved problem.
- **Ink, Paper and Blueprint** themes, and high contrast in each.
- **Search** (Ctrl+K) finds lessons, practice and growing systems. A part's Guide page lists the lessons about it.

### Changed
- What the app called a "lesson" and is a played walk-through is now a **sample**. Samples, their checks and links
  (`katabox-arch://lesson/<id>`) work as before.
- A click on a problem shows it; a double click, Enter or **Start** opens it.
- Save, open, import and export are in the "…" and Share menus.
- The story shows one chapter at a time. The Guide compares products one at a time or **Side by side**.
- **AI interviewer:** the clock leads. The interviewer is told the phase with every turn, and **Move on** goes to the
  next one early (prompt version 2).
- Progress exports and automatic backups use format `katabox-arch-export/v3`, which adds lessons and practice.
  Versions 1 and 2 still import.
- `user.db` gains the `learning` table (migration 0013).
- Panel widths set in 0.7.0 are reset once.

### Fixed
- A problem's picture appears at once; how busy its parts are follows when it has been measured.
- A tall design no longer touches the run panel in a small window.

## [0.7.0] - 2026-12-06

An AI review release. An optional AI reviews your design, explains it and interviews you, with your own Anthropic
key or a model on your computer, and only when you press a button. It never changes a score: the simulator and the
judge grade exactly as in 0.6.0.

### Added
- **AI review, off by default** (ADR 0033): Settings › AI picks Anthropic (Sonnet 5.5, Haiku 5.5, Opus 5.5 or any
  model id) or an OpenAI-compatible server (Ollama, LM Studio, OpenAI or a custom URL), with Test connection,
  timeouts, the tokens used per model, and Clear AI history. The key lives only in the system keychain (Windows
  Credential Manager) and never comes back to the app's screens (ADR 0034).
- **Review my design:** on a problem (the latest submission), in the Results dialog and in the Sandbox (after a
  run). It shows a summary, strengths, issues by severity with the cards they're about and Guide links, a
  four-area "AI opinion", trade-offs, and three follow-up questions with short threads.
- **Explain my design:** an overview, a step-by-step walkthrough per request type that marks cards on the canvas
  and hops in the sequence view, what happens at peak, and things to look at. It works without a run.
- **AI interviewer:** a 45-minute interview in five phases, with pause and up to 40 questions, held on the
  problem's page with a chat beside the canvas. It ends with the judge's score next to the AI's debrief (ADR
  0036). The classic interview mode is unchanged and stays the default.
- **A preview before sending:** the exact request body, the endpoint, the model, estimated tokens and, for
  Anthropic, the most it can cost. One switch hides it for every feature.
- **The output contract:** every answer is checked in Rust (cards, links, sizes) before it's shown, with one repair
  turn. Problem and design text is fenced as data, never instructions (ADR 0035).
- **An eval set** for maintainers (`ka-review eval`): 10 flawed and 5 reference designs, measuring how often reviews
  find the flaw and raise false alarms. An offline test runs in CI.

### Changed
- Progress exports and automatic backups use format `katabox-arch-export/v2`, which adds AI history. Version 1
  files still import.
- With AI set up, "Practise it as an interview" first asks whether you want the classic interview or the AI
  interviewer.

### Database
- `user.db` migration 0012 adds the AI tables: saved answers, follow-up threads, AI interviews and token counts.

### Privacy
- No telemetry, still. The app connects to the AI provider you configured only when you press Review, Explain, Send
  or Test connection. With a model on your computer, nothing leaves it.

## [0.6.0] - 2026-12-05

A features release. Problem briefs in Brazilian Portuguese, plus six features for practising more often: re-solve
reminders, a request sequence view, a daily kata, opening a design by dropping it, editing in the web viewer, and
`katabox-arch://` links. The simulator and the judge grade exactly as in 0.5.0.

### Added
- **Problems in Brazilian Portuguese:** every problem's statement, hints and editorial, every twist, the 12 game days
  and the story, with English as the fallback (ADR 0026). Outage replays, Find-the-flaw drills and Guide prose stay
  in English.
- **Re-solve reminders:** solved problems come back for a fresh attempt on a spaced schedule (3 days after the first solve, then 7, 21, 60 and 180), from
  scratch or as a twist that starts from your own design; on Home and in Progress (ADR 0027).
- **Request sequence view:** for any design and request type, a sequence diagram of the route one request takes,
  with each hop's network time and time at the card from the last run; from the run controls and the lesson player
  (ADR 0028).
- **Daily kata:** one problem, one twist and one estimation drill a day, the same for everyone with the same date; an
  optional 60-minute clock that follows you while you solve; timed estimation drills (90 s each) (ADR 0029).
- **Drop to open:** drop a `.kbarch` file anywhere on the window to open it (ADR 0030).
- **Web viewer editing:** the web viewer can edit a shared design with the library, canvas and inspector, and copy a
  new link; nothing is stored beyond the link (ADR 0031).
- **`katabox-arch://` links:** `katabox-arch://problem/<id>` and `katabox-arch://lesson/<id>` open that page; the
  installers register the scheme for the current user and remove it on uninstall; a link opened while the app runs
  reaches the open window (ADR 0032).

### Changed
- **The streak counts days with a daily kata done** (it counted days with any submission). It starts at 0 after the
  upgrade.
- Only one copy of the app runs at a time: starting it again brings the open window forward.

### Database
- `user.db` migration 0011 keeps the days a daily kata was done and its clock time.

## [0.5.0] - 2026-12-05

A simulator accuracy pass. Seven fixes to how the simulator counts, prices and measures, each recorded in
ADR 0025, with the problems they affected re-tuned so every reference still passes and every first try still
fails a hidden test.

### Simulator changes
What moved, problem by problem, is in [docs/sim-accuracy-0.5.0.md](docs/sim-accuracy-0.5.0.md).
- **Stale reads are exact:** a test that limits stale reads runs every request, not a sample (sampling
  under-counted them). Two twists re-tuned.
- **A key picks its partition alone:** a key read by one request type and written by another now queues on the
  same NoSQL partition or SQL shard.
- **CDNs fill when the origin answers:** misses for one object all reach the origin unless the CDN's new
  **"Coalesce misses (stampede guard)"** is on, and an edge copy of an object written since it was fetched counts
  as a stale read. Problems can set how old a copy may be (`stale_after_s`), and request types can be immutable.
- **Billing gaps closed:** a client's direct upload to object storage is billed as a PUT; a Temporal scheduler is
  billed per run; SQL concurrency above the default costs a bigger machine; CDNs and buckets bill the bytes they
  send to clients (CloudFront $0.085/GB, S3 $0.09/GB, Cloudflare and R2 free). Read-Heavy Wiki, Geo Tiles and Large
  File Transfer Links have larger budgets; sixteen problems' costs moved.
- **Longer background work:** a Background Worker's task may take up to an hour and its fleet 512 instances, and
  latencies above 66 s are measured instead of shown as 66 s.
- **Write batching:** a Background Worker can group its writes to object storage ("Results per write", "Batch
  wait"), paying one PUT per batch.

### Changed
- Editorials, hints and statements of the affected problems re-measured in English and Spanish.
- Authoring tools: `ka-pack seeds` reports the closest limit of any kind, `--problems` loads only those problems,
  and `ka-pack try` shows how busy each partition is.

## [0.4.1] - 2026-12-05

Quality fixes. The simulator and the judge are unchanged; four problems were re-tuned or gained a cost challenge, and
every other problem grades exactly as in 0.4.0.

### Added
- **Story page:** the chapter map, larger, with each chapter's title and a progress bar; every chapter has its own
  picture of the link shortener at that point in its growth.
- **Automatic backups on exit** too: when a backup folder is set and one is due, closing the app writes it (the same
  schedule as at start, so many restarts in a day still write one).
- **Cost challenges** for Read-Heavy Wiki (no CDN: in the simulator bandwidth isn't billed, so origin servers with a
  cache carry the spike for a fraction of the CDN's request price) and Backfill Beside the Live Stream (a cheaper
  warehouse, with the priority that makes it work).

### Changed
- **Billing Events, Exactly Once:** a larger reference (10 ClickHouse nodes, 80 partitions, 80 Flink slots) with room
  in the retry storm on every seed; budget $4,000 → $4,900, twist budgets to match.
- **The Warehouse Goes Down:** the outage tests run 40 minutes (as its twists do), so their p95 measures the ordinary
  path instead of the outage's retry waits; the catch-up is still judged 50 s after the warehouse is back.
- **Decision guides:** each problem chip shows one key piece, drawn large enough to read.
- **Security:** `cargo deny check` runs every section (advisories, bans, licences, sources) in CI. Updated time, url
  and plist (with quick-xml); the remaining advisories are recorded in `deny.toml` with a reason and a review date.

### Fixed
- Editorial costs in Backfill Beside the Live Stream and Billing Events, Exactly Once (they predated the Flink price
  change), and the "no cost challenge" claims in Read-Heavy Wiki and Backfill Beside the Live Stream.
- Desktop dev builds no longer take hours after a content change (the build script compiles optimized).

## [0.4.0] - 2026-11-30

Eight new ways to practise: see your runs on a cost vs latency chart, learn the numbers with flashcards, export a
design document, take on "what if" twists, write and share your own problems, run a class, go on call in game days,
and grow one product from 100 users to 100 million. Every problem from 0.3.0 grades exactly as before.

### Added
- **Cost vs latency chart.** Every judged run is kept (p95, p99, errors, cost). A problem's page and Progress ›
  History plot your runs against the reference and naive designs, with the budget and SLO lines and your best run
  marked.
- **Numbers flashcards.** A daily mini-deck on Home, from the numbers cheat sheet (latency, throughput, sizes, cost).
  Cards come back through the review queue, and each card links to the estimation drills that use it.
- **Design document export.** Any design becomes a document: the 2D and isometric diagrams, the requirements and SLOs,
  what it measured (with the chart), cost by card, trade-offs and open risks. It saves as Markdown with SVG pictures,
  or as a PDF.
- **"What if" twists.** Every problem has two (340 in all): ten times the traffic, a lost Region, half the budget, an
  EU data rule, a provider outage, or a sharper version of one of its tests. A twist opens once you solve its problem
  and starts from your own design. Twists count toward a new badge group.
- **Problem editor.** Write a problem in the app: the brief, the numbers, the traffic, the tests (from presets), and a
  reference and a naive design from the canvas. Verify checks it like a built-in problem (20 seeds and the
  half-cost search). Export packs it as a `.kbpack` anyone can install. No Developer setting is needed.
- **Classroom mode.** A teacher writes an assignment and saves it as a file. Students import it, solve, and save a
  hand-in. The teacher imports the hand-ins and sees a results table in which every design is judged again. Files
  only: no server, no accounts, nothing sent anywhere.
- **Game days.** Twelve live incident drills from the outage replays. Something fails at a moment you don't know;
  alerts fire from the metrics; you follow a runbook and pick mitigations while the clock runs. You're scored on time
  to act, time to recover, failed requests and cost. A timeline shows what happened, and past plays replay exactly.
- **Story mode: from 100 users to 100 million.** One link shortener over eight chapters: a launch, a first article,
  hot links, a million users, a lost Region, European customers, a viral week, a hundred million users. Each chapter
  starts from your own design of the one before, with a lesson before it and a game day after it. The chapter map is
  on Home.
- **Simulator** (ADR 0023): a `scale` event (an operator adding instances at a moment). An autoscaling group keeps an
  operator's scale-out. Designs that don't use it run exactly as before.

### Fixed
- **API Key Service's reference** keeps its cached keys for 2 seconds instead of 5. In a full, unsampled run of the
  hidden "everyone rotates their keys" test it served 3.7% revoked keys, over the 3% limit; the app's (sampled) runs
  showed 1%. The editorial and hints say 2 seconds.

### Added
- **Design documents:** Export → Design document (Markdown or PDF) writes the design up. It includes:
  - the 2D and isometric diagrams and, for a problem, the requirements and SLOs;
  - every card with its monthly cost and how busy it was, and every test's results;
  - the cost and latency trade-offs with your runs, and the open risks (failed tests, busy cards, single points of
    failure).
  - Markdown saves the pictures as SVG files beside the document (ADR 0019).
- **Numbers to know:** flashcards from the numbers cheat sheet on Home, up to five a day. Ones you missed come back
  for review first, then new ones, in an order that changes daily. Each card asks roughly how big a number is (four
  choices a factor of ten apart), explains it, and links to the estimation drills that use it (ADR 0018).
- **Cost against latency:** every judged run of a problem on one chart, from your first run. Passed runs are dots and
  failed runs crosses; the cheapest passing run is ringed "Best". The budget and the p95 limit are dashed lines.
  Once solved, the reference (a star) and the naive design (a square) join it. The same numbers are in a table. It
  appears on the problem's Brief and in Progress › History, for any problem you have run. Runs now keep their p99 and
  error rate too (`user.db` migration 0008, filled in for older runs from their judgement; ADR 0017).

## [0.3.0] - 2026-11-30

Eighty-five new problems, which doubles the catalogue to 170. Every problem that shipped in 0.2.1 grades exactly as
before.

### Added
- **85 problems.** Each has a brief, hidden tests, three hints, an editorial (English and Spanish), reference and
  naive designs, and two estimation drills.
  - **Core Set 4, product features:** Link Previews to Newsletter to 50 Million Readers.
  - **Core Set 5, platforms and infrastructure:** Uptime Checker to Zero-Downtime Schema Migration.
  - **Core Set 6, scale and resilience:** Read-Heavy Wiki to Core Banking Ledger Across Regions.
  - **AI systems Set 2:** Translation Service to Multimodal Search.
  - **Data engineering Set 2:** Data Quality Checks and Alerts to Data Mesh Across Domains.
- **43 more "Same SLO, half the cost" challenges** (73 in all) and **170 more estimation drills** (416).
- **Simulator** (ADR 0016), all opt-in; designs that don't use them run exactly as before:
  - **Cache nodes and hashing:** a cache spreads its keys over `nodes`, by `hash mod nodes` or a consistent-hash
    ring. When a node joins or leaves, the keys that move miss once: nearly all of them with modulo hashing, about
    one node's share with a ring.
  - **Schema changes:** a service can ship messages its consumers can't read. A queue retries and dead-letters them,
    and a stream's partition stops behind the first one. A queue or stream with **Check schemas at publish** refuses
    them, so the producer sees the error.
  - **SageMaker Training**, a Batch product for GPU training, with spot capacity and checkpoints. GPU work run on a CPU
    cluster takes 30 times as long.
- **Learning paths** gain the new problems; **Guide entries** list them under "Practice it"; 14 more links to
  related KataBox practice.

### Fixed
- **A cache's "Conditional writes"** (SET NX) now does what it says. A write to a cache used as a store (a seat hold,
  a counter) on a contended key can race like a database write, and the setting makes it atomic. Before, the setting
  had no effect. No problem from 0.2.1 used it.
- **Sample thumbnails** draw each lesson's last step, so lessons that start from the same design look different. Name
  tags stay inside the frame, and cards show names instead of raw ids such as `lb` and `db`.
- `ka-pack challenge --write` is accepted, as its usage text says.

## [0.2.1] - 2026-11-29

UX fixes. No change to the simulation or the judge: every problem's results are the same as in 0.2.0.

### Added
- **Settings → Data:** export your progress to one `.kbarch.json` file and import it on another computer (a preview
  first, then a merge where the newer record wins and nothing you have done is lost; strict checks, a 32 MB cap,
  only allow-listed settings). **Automatic backups** to a folder you choose, every 1–30 days, keeping the newest
  few; only files named `katabox-arch-backup-YYYYMMDD-HHMMSS.kbarch.json` are ever deleted. Format: ADR 0015.
- **Settings → About:** the content that ships, the data folder, licence and third-party notices, the documentation
  and changelog addresses to copy, the keyboard shortcuts and Copy diagnostics.
- **Progress → History:** your recent runs, lessons and interviews.
- **Samples:** filter by learning path (chips with counts), search, and Not watched; watched lessons are marked.
- **Problems → Topics:** a searchable picker of the topic tags grouped under eight families, with removable chips.

### Changed
- **Progress** is in tabs: Overview, Badges and History. The tab is in the page's address.
- **Settings** shows one section at a time, like KataBox; the section is in the address and the search finds a
  setting in any section.
- **Home** shows at most five lessons: the tour first until watched, then the ones you haven't watched, then the
  rest, in an order that changes once a day, plus "All samples →".
- **Problems:** the tag cloud is gone; a row shows two of its tags on hover or focus. Topic filters are in the
  address (`?tags=`).
- **Guide entries:** "In the simulator" wraps more than three products into compact rows (no tall empty rows or
  clipped column); "The products compared" marks plain yes/no rows with ✓/✕; practice rows show the problem's
  pieces as larger glyphs.

### Fixed
- **A second scrollbar** on Guide entries, patterns and Settings: hidden labels stretched the window. The page area
  is now the only thing that scrolls.

## [0.2.0] - 2026-11-29

The first release. It holds everything below; the items first in each list are new since the 0.1.0 builds.

### Added
- **37 lessons** (Samples): short played stories that build a design step by step, each with live traffic, a
  number called out per step and a two-question check at the end. They cover caching, queues, hot keys, retries,
  failover, idempotent payments, rate limits, search, fan-out, model serving and more.
- **42 concept cards** (one per component kind) and **4 more decision guides** (8 in all, from SQL or NoSQL to
  push or pull fan-out). A decision guide's answer lists the problems that use it.
- **A glossary** inside captions: underlined terms explain themselves on hover or focus.
- **Estimation trainer:** a log slider, the ratio to the right answer, a magnitude bar and the worked solution;
  an estimate card on Home and estimates on Progress.
- **Interview mode:** a timed run through requirements, a design and a debrief scored on a fixed rubric.
- **Brazilian Portuguese** (pt-BR) for the app, the lessons and their checks, concept cards, decision guides and the glossary (Guide prose and
  problem statements are still in English).
- **Badges** per track, cost challenge, replay, lesson, estimate and interview, worked out from your progress.
- **Open in KataBox** (Windows): related KataBox topics and problems open directly in KataBox.
- **Web viewer:** a copied share link opens in a read-only web page that plays the design in the browser (the
  same simulator, compiled to WebAssembly), in 2D or Iso, with a gallery of the lessons' designs. Copy share link
  is on. The page goes live once the project's GitHub Pages site is turned on.
- **Paper and Ink themes** and a shared stage renderer: **Watch · Iso** plays a run on an isometric scene, with
  pan and zoom and tags only where they matter on large designs. Home, the Guide, the lessons and the decision
  guides use the same scenes.
- **Results:** "Why this verdict" names each failed test's broken limit and the card that gave way, with "Show the
  moment"; "Compared with your previous run" shows verdicts per test, what changed and where the monthly cost
  moved.
- **Guide entries:** key numbers as chips, ✓/✕ in comparison tables, each practice problem's system as a picture,
  and "Try it yourself" on concept cards.
- **Run length** setting for the Sandbox (60, 120 or 300 s).
- **17 new component kinds** (25 → 42): WebSocket gateway, identity provider, third-party API, model inference,
  batch compute, media server, coordination service, vector store, warehouse, lakehouse, time-series DB, graph DB,
  connection pooler, stream processor, MQTT broker, connector and feature-flag config, plus 45 new product flavours
  on existing kinds. Each has a glyph, a Guide entry with "What isn't simulated" and how it is billed.
- **Simulator:** long-lived connections and reconnect storms; token-metered model calls (TTFT, rate limits);
  semantic caching; batch jobs (skew, salting, speculation, spot); stream windows and late events; warehouse
  scans (partition pruning, small files, result cache); quorum locks, split-brain and fencing; client retries,
  timeouts, circuit breakers, bulkheads, load shedding, staged deploys, config pushes, DNS failover; data
  residency; serve-stale and stampede guard on caches; Region tags and a service mesh on zones.
- **Set 3: 15 more problems** (#31–45), from a Weather Proxy to Fraud Detection, with hints, editorials and
  estimation drills.
- **Outage replays:** 20 well-known kinds of incident (cache stampede, retry storm, split brain, bad deploy, a
  global config push and more). Each tells what happened, plays the incident on the design as it was, then asks
  you to fix it so it survives the incident, a normal day and an aftershock. A Replays page and an
  incident-response learning path.
- **AI systems track:** 20 problems (chatbots, RAG, provider failover, self-hosted serving, batch inference, GPU
  scheduling and more), judged on latency, time to first token, rate limits, cost and failures — never on answer
  quality. An ai-systems learning path.
- **Data engineering track:** 20 problems (ETL, CDC, lakehouse compaction, late events, deduplication, skewed
  joins, GDPR deletes, data residency, reprocessing and more). A data-engineering learning path.
- **Copy share link** (Export menu): a design travels compressed in the link itself; designs too large for a link
  are refused with advice to share the file.
- **Simulator:** stale answers reach requests waiting on the same miss; replicated caches resync after a restart;
  conditional writes; poison messages; rate limiters that fail open or closed; bulk/live priority on queues and
  streams; synchronous and quorum SQL replication; writes lost in an async failover; a batch API mode for model
  calls.
- **Calibration:** 231 figures now cite a source or are marked as modelling choices; outage replays link to
  public write-ups of similar incidents.
- **Same SLO, half the cost:** after solving a problem, beat a cost target (half the reference, or the proven
  ratio) with every test still passing; a badge and filter on Problems, a banner in the brief, and a Progress page
  with per-track counts.
- **Set 2: 15 more problems** (#16–30), from Image Thumbnails to an Order-Matching Exchange, each with hints, an
  editorial (with "What the simulator leaves out" where it matters) and estimation drills. Learning paths include
  them.
- **Problem packs:** import a `.kbpack` with a preview (author as stated, SHA-256, problems); every pack is checked
  (files, text and a judged run of every design) before it installs; a badge and a source filter on Problems;
  uninstall in Settings keeps your history. `ka-pack pack` builds packs.
- **Export:** copy or save a design as a Mermaid diagram; save it as an SVG or PNG image; save a run as a WebM video
  (up to 60 s, in real time), including a failed test's replay from Results.
- **Printable Guide:** print the whole Guide (then the glossary), an entry, a pattern (with its template's picture)
  or a learning path, as a PDF (Windows) or as a self-contained print-ready HTML page.
- **docker-compose import:** a `docker-compose.yml` becomes a new design, with services mapped by image,
  `depends_on`/`links` as connections the wiring rules allow, and a summary of what was guessed, clamped or left out.
  Oversized and alias-bomb files are refused.
- **Related in KataBox** on Guide entries, patterns and problems.
- **Results and briefs show p99 limits** where a test has one.
- **Accessibility:** cards and connections have full names, the side panel's tabs follow the ARIA pattern, and run
  changes are announced. Reduced motion now follows the system everywhere.
- **Simulator:** unfinished work at the end of a run counts at its age; reads stay in the caller's Region;
  zone tests can target the Region holding the primary.
- **Docs:** user guide (English and Spanish), pack and problem authoring guides, known issues.
- **Practice modes:**
  - A **Numbers cheat sheet** (31 figures, with sources), linked from every problem brief.
  - **Estimation drills:** 37 back-of-the-envelope questions for Set 1, with worked solutions, an "Estimate first"
    panel in each brief and a drill page.
  - **Find the flaw:** 10 designs that pass a normal day but hide one flaw a test exposes.
  - **Learning paths:** 5 ordered tracks through the Guide, patterns, problems and drills; Home recommends the next
    step of the path you follow.
  - **Quizzes** at the end of every Guide entry and pattern (105 questions). Missed questions come back for spaced
    review (1, 3, 7 and 21 days).
- **Simulator:** worker leases (redelivery after a visibility or session timeout), change data capture, cost per
  shard, DynamoDB write units, SQL "Read from", provider rate cuts, link partitions between zones, and p99 targets.
- Glossary terms show their definition on hover or focus.
- 12 more concept cards.
- Properties left at their default follow calibration; the Inspector marks defaults and can reset a property.
- **Autoscaling groups** are frames around compute cards, with a scaling policy (flavour,
  minimum and maximum instances, target utilisation, scale-out delay) edited in the Inspector.
- Edges that share a side of a card spread out along it instead of meeting at one point.
- SQL databases have a **Failover time** property.
- **Live runs in the Sandbox:**
  - **Run** plays the design against normal traffic or a ×4 spike, generated from the clients' request rates.
  - The **Metrics** tab shows live p95 latency, throughput, error rate and cost per month, plus the busiest
    components.
  - Pause, resume, stop and speed (0.25× to 8×).
  - Editing the design during a run restarts it with the change.
  - Requests travel the connections as coloured dots, one colour per request type. Cache hits flash and dropped
    requests show a cross.
  - Each card shows how busy it is and its queue, as text and a coloured bar; overloaded cards shake.
  - With reduced motion, connections show their requests per second instead of moving dots.
  - **A timeline under the canvas:** play/pause, the clock, a scrubber that jumps to any moment, the speed, and a
    marker for each failure.
  - **Inject** breaks the selected card at the current moment (kill it, slow it down, empty a cache) or triples the
    traffic. The run continues from there.
  - **A "Kill a node at 20 s" traffic preset.**
  - The Metrics tab plots p95 latency per second.
  - **Stale reads.** Reads served by a lagging replica, or by a cached copy older than the last write, are counted and
    shown as a Metrics tile.
  - **Find breaking point** (Metrics tab) pushes the traffic up until the design fails, then reports how much it
    holds and the first component to give way.
  - **The simulation models failures:**
    - dead cards are noticed by health checks after a few seconds;
    - databases fail over to a replica;
    - a dead cache turns into misses;
    - autoscaling groups add and remove instances as load changes.

- **Problems:**
  - **The catalogue:** search, difficulty and topic filters, status and best score, plus Continue and Random
    problem.
  - **Each problem opens the editor with a Brief tab:** the statement, targets, traffic, external providers, its
    tests (hidden ones by name only), hints you reveal one at a time, and the editorial once solved.
  - **Drafts** save as you work.
  - **Submit** judges the design on every test. Results show the verdict, a score (correctness, cost, latency), each
    test's numbers, the bottleneck of a failing test, and "Replay at failure", which plays that test from just
    before it broke.
  - **Home** shows the problem to continue, the recommended next one, and your streak.
  - **Opening a design file made for a problem** opens it on that problem's page.
  - **Once a problem is solved:**
    - **Compare with reference** shows your design and the reference side by side, with linked zoom and pan, or
      overlaid, the reference drawn faintly behind yours;
    - **a cost vs speed chart** places every accepted submission against the reference.
  - **A failed submission's results** offer the next hint.
- **The Component Guide:**
  - **25 entries**, one per component, in English and Spanish. Each covers what it does, when to use it and when
    to skip it, how the simulator models it (every number read from the simulator itself), the products compared,
    common pitfalls, trade-offs, practice problems, related components, an interview tip and vendor sources.
  - **The index** groups entries by category, with search, a "Start here" path and read marks.
  - **Concept cards** for the six "Start here" components (Load Balancer, App Server, Cache, SQL Database,
    Queue, CDN) play inline in their entries, with live traffic and checked numbers.
  - **Open entries from anywhere:** the library's info button shows a quick look, the Inspector's "Learn more"
    opens the entry at "In the simulator", and Ctrl+K finds every entry.
- **"Which one do I need?"** Four short decision guides (SQL or NoSQL, queue/stream/pub-sub, cache or CDN, load
  balancer or API gateway) that end at the right Guide entry, with the reason.
- **A glossary** of 42 terms the app uses, searchable, each linked to its Guide entry where there is one.
- **The pattern library:** 10 patterns (cache-aside, read replicas, fan-out, transactional outbox, saga, CQRS,
  sharding, circuit breaker, backpressure, rate limiting). Each page covers the problem it solves, how it works, when
  to use it, gains and costs, and how much of it the simulator shows. **Insert into the Sandbox** adds the pattern's
  cards to your design, centred in the view, as one undo step.
- **Samples:**
  - **Five animated walkthroughs:** Hello, Traffic (the first-run tour), URL Shortener at scale, News Feed:
    fan-out, Chat with WebSockets, and Flash Sale. Every number they call out is checked against the simulator.
  - **Home** shows them under "Watch how it works". The card under the pointer, or the first one, plays a live
    6-second preview; the others are still pictures, and nothing moves with reduced motion.
  - **Home offers the tour once**; it always stays in Samples.
  - **The player** pans the camera to each step and dims what isn't in focus. Each step has a caption, plays live
    traffic, and calls out the number that changed.
  - Step with Previous and Next, the step dots or the arrow keys, and Replay step plays a step again.
  - **Try it yourself** copies the step's design into the Sandbox.
  - **Set 1:** 15 problems, from URL Shortener to Online Judge, each with a statement, hints and an editorial in
    English and Spanish.

### Changed
- The Solve toolbar folds its file and edit buttons into a "⋯" menu below 1600 px wide; Submit always shows.
- AI Voice Assistant, Fraud Detection and Real-Time Bidding references now pass their hidden tests with a wider
  margin (≤ 85% of the limit on every seed); their costs, budgets and verdicts are unchanged.
- **A warehouse's instances share their scan rate** among the queries running at once (BigQuery on demand
  excepted). DE 2, 3, 9, 10, 14 and 17 were re-sized for it; DE 2 and DE 9 gained a cost challenge.
- **Chaos tests can target a provider:** a model provider's outage or limit cut in AI 1 hits every key held with
  it, and DE 17 also loses the other EU Region.
- AI 13 and Web Search references hold their tests with a wider margin across seeds; replays fit the canvas at
  0.8 zoom; the Inspector hides a hosted model's GPU settings and shows problem-set limits disabled.
- `PRIVACY.md`, `SECURITY.md` and `CONTRIBUTING.md`; the user guide covers 85 problems, tracks, replays and cost
  challenges.
- **Prices are list prices** (us-east-1, on demand) for DNS, SQS, RabbitMQ, Kafka (MSK), Kinesis, SNS, Google
  Pub/Sub, Redis Pub/Sub, S3, GCS, DynamoDB, Cassandra and MongoDB, each cited in `docs/calibration.md`: reads and
  writes are priced apart, shards and partitions where the product bills them, and DNS only for the queries that
  aren't cached (`query_ratio`). Problem budgets moved with their references; every verdict stays the same except
  Web Crawler's first-try design, which now fits the budget on the normal day (it still fails the hidden tests).
- **The live cost matches Results** once a run ends, and both say which test's load and which prices they use. Test
  results show each test's availability limit and any lost messages; the brief shows a test's own availability limit.
- The Guide shows prices per shard and per write where a product has them, and says how the simulator bills it.
- Design files are format version 2. Version 1 files still open: an Autoscaling card becomes a
  frame around what it scaled, and two retired properties (SQL read replicas, CDN hit rate) are
  dropped.
- The Inspector's Label field shows the product name as its placeholder.
- "Fit the design" never zooms out below 80%, so card text stays readable.
- **Calibrated defaults:**
  - Component defaults are calibrated per product, and every figure is listed with its source in
    `docs/calibration.md`. Examples: PostgreSQL's 100 connections, MySQL's 151, Sidekiq's 5 threads, Cloud Run's
    limits.
  - The Inspector tags these figures as "ballpark" or "cited", in place of the old "placeholders" note.

### Fixed
- The Paths page loads as its own chunk again (Home no longer pulls it into the main bundle).
- Inside a problem, the run's test picker could be empty after a remount, and Run then played a Sandbox preset.
- Saving a design failed after the format moved to version 2 (the editor still wrote version 1).
- A layout loop that re-measured the canvas every frame whenever zones or notes were on screen.
- React Flow's "parent container needs a width and a height" warning when opening the Sandbox.

[Unreleased]: https://github.com/kaspal/KataBox-Arch/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/kaspal/KataBox-Arch/releases/tag/v0.2.0
