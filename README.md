# KataBox Arch

<img src="apps/desktop/src-tauri/icons/128x128.png" alt="" width="96" height="96" align="right">

**System design practice for your desktop, LeetCode style.** KataBox Arch is a free, open-source, offline playground for system design. You drag real components onto a canvas (PostgreSQL, Redis, Kafka, NGINX, S3 and many more, by their real product names), wire them, and run a deterministic traffic simulation that animates every request. Then you submit, and hidden tests judge your design against the problem's targets for latency, availability and cost.

[Leer en español](README.es.md)

> **Status:** pre-release (0.3.0), Windows only. There is no published installer yet, so [build it from source](#build-from-source). Linux is planned. KataBox Arch is the sister project of [KataBox](https://github.com/kaspal/katabox), offline coding practice.

## Features

- **42 component kinds in 163 product flavours:** clients, DNS, CDNs, load balancers, API gateways, app servers, queues, streams, SQL and NoSQL databases, caches, object storage, search, model inference, vector stores, warehouses and lakehouses, among others. Regions, availability zones, autoscaling groups and sticky notes frame the design, and the wiring rules explain every connection they refuse.
- **170 problems in three tracks:** Core (90, in Sets 1–6, from a URL Shortener to a Core Banking Ledger Across Regions), AI systems (40) and Data engineering (40). 54 easy, 62 medium and 54 hard. Each has a brief with targets, visible and hidden tests, three hints and an editorial.
- **340 "what if" twists:** every problem has two (ten times the traffic, a lost Region, half the budget, an EU data rule, a provider outage, a sharper test). They open once you solve it and start from your design.
- **Story mode, from 100 users to 100 million:** one link shortener over 8 chapters, each starting from your design of the one before, with a lesson before it and a game day after it.
- **12 game days:** live incident drills. Something fails at a moment you don't know; watch the alerts, follow the runbook and mitigate while the clock runs. Scored on time to act and recover, failed requests and cost, with a timeline and exact replays.
- **20 outage replays:** watch a real kind of incident (a retry storm, a cache stampede, split brain, a bad config push) unfold step by step, then fix it and submit the fix. Each links to real public postmortems (39 in all).
- **10 "Find the flaw" drills:** designs that look fine and pass a normal day, each with one flaw a test exposes.
- **The simulator:** deterministic, with every request drawn as a moving packet and each card showing its load. Inject chaos while it runs (kill a card, slow it down, flush a cache, triple the traffic). It models failover, replication lag and stale reads, client retries and timeouts, circuit breakers, load shedding and autoscaling. **Find breaking point** finds how much traffic a design holds, and costs come from cited list prices.
- **The judge:** hidden tests for spikes, dead nodes and hot keys; a score out of 100 for correctness, cost and latency headroom; **Replay at failure** jumps to the moment a test broke, hidden ones included; once solved, **Compare with reference**; and a cost vs latency chart of every run you submit, against the reference and naive designs.
- **"Same SLO, half the cost":** 73 problems have a cost challenge that unlocks once you solve them: pass every test again on half the reference's budget (or 20–45% less, where half can't be done).
- **Lessons:** 37 played lessons that build a design step by step with live traffic, call out the number that changed, explain terms as you read and end with a two-question check.
- **Learn:** the Component Guide (42 entries, each with an animated concept card), 10 patterns, 8 decision guides, a glossary of 62 terms and a numbers cheat sheet of 43 figures.
- **Practice:** 8 learning paths, 156 quiz questions with spaced review of the ones you miss, 416 back-of-the-envelope estimation drills with a trainer that shows how far off you were and the worked answer, numbers flashcards in a daily mini-deck, an interview mode with a timer and a debrief, and badges. **Daily kata:** one problem, one twist and one estimation a day, with an optional clock and a streak; timed estimation drills; and **re-solve reminders** that bring solved problems back on a spaced schedule.
- **Watch it run:** Edit · 2D or Watch · Iso, an isometric scene of the run with pan and zoom; Paper and Ink themes; after a submit, **Why this verdict** and a comparison with your previous run; a **sequence view** of the route one request takes, with each hop's time.
- **AI review (optional, off by default):** **Review my design**, **Explain my design** and an **AI interviewer**, with your own Anthropic key or a free model on your computer (Ollama, LM Studio). A preview shows exactly what is sent, only when you press a button, and the AI never changes a score.
- **Write your own problems** in the app and check them like built-in ones, then share them as packs. **Problem packs:** share problem sets as `.kbpack` files. A pack holds only text and designs, and every import is checked first (checksums, sizes, markup) and judged before anything is installed.
- **Classroom mode:** assignments and hand-ins as files; the teacher's app judges every handed-in design again. No server, no accounts.
- **Export:** a design document (diagrams, requirements, measured numbers, costs, risks) as Markdown or PDF, PNG and SVG images, a WebM video of a run, Mermaid diagrams, the Guide printed to PDF or print-ready HTML, and a share link that the web viewer plays and edits in the browser (an edited design goes into a new link).
- **Import a `docker-compose.yml`** as a starting design, drop a `.kbarch` on the window to open it, or open a problem or lesson from a `katabox-arch://problem/<id>` or `katabox-arch://lesson/<id>` link.
- **Accessibility:** keyboard wiring, high contrast, reduced motion, and colours that always come with an icon or a label.
- **Three interface languages:** English and Spanish, including every problem, hint and Guide entry, and Brazilian Portuguese for the app, every problem, hint, editorial and twist, the game days, the story, the lessons and the decision guides.

## Screenshots

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-ink.png">
  <img src="docs/images/home-paper.png" alt="Home in the Paper theme: an isometric scene of a design under load, practice cards (a review, the problem to continue, the next step on a learning path, estimation drills) and the streak">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/solve-ink.png">
  <img src="docs/images/solve-paper.png" alt="Solving a problem in Edit · 2D: the component library, a design on the canvas during a live run with each card's load, live checks and cost, and the metrics panel">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/watch-iso-ink.png">
  <img src="docs/images/watch-iso-paper.png" alt="Watch · Iso: a live run of the News Feed reference drawn as an isometric scene, with requests moving between the cards and the busiest card called out">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/lesson-ink.png">
  <img src="docs/images/lesson-paper.png" alt="A lesson: step 3 of Flash Sale, with a caption, the error rate before and after the change, and the busiest card while traffic plays">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/guide-ink.png">
  <img src="docs/images/guide-paper.png" alt="A Component Guide entry: key numbers as chips, what it does, when to use it or skip it, a concept card and the products compared">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/results-ink.png">
  <img src="docs/images/results-paper.png" alt="Results after a submit: the score, Why this verdict with the broken limit and the card that gave way, and the comparison with the previous run">
</picture>


## How it works

1. **Design:** pick a problem, read its targets, and build a design on the canvas.
2. **Run:** play a test live and watch where the requests queue up, slow down or fail.
3. **Judge:** submit; every test runs, hidden ones included, and you get a verdict per test and a score.
4. **Learn:** hints, the editorial, the Guide and the reference design show what you missed.

The simulation is deterministic: the same design and the same seed always give the same result, on every machine. It is also simplified on purpose. Every figure it uses is either cited, a rule of thumb, or a modelling choice, and [docs/calibration.md](docs/calibration.md) says which.

## System requirements

- **Windows 10 or 11, 64-bit (x64).**
- **WebView2.** It comes with Windows 10 and 11.
- **Disk space:** about 16 MB (the app and its built-in content).

Linux is not available yet.

## Build from source

You need Rust (stable, 1.99 or later; see `rust-toolchain.toml`), Node 22 or later, and pnpm 10.

```sh
pnpm install
pnpm dev               # run the app
cargo test             # Rust tests
pnpm test              # UI tests
pnpm release:build     # build the installers
```

Builds are not code-signed, so Windows SmartScreen may show "Windows protected your PC" when you run an installer you built. Click **More info**, then **Run anyway**.

[docs/development.md](docs/development.md) has the workspace layout and every check.

## Where your data lives

| What | Where |
| --- | --- |
| Your progress, submissions, drafts, quiz reviews, settings and recent files (`user.db`), installed problem packs (`packs\`), and a backup of `user.db` taken before each upgrade of its format | `%APPDATA%\dev.katabox.arch` |
| The web view's own data (WebView2) | `%LOCALAPPDATA%\dev.katabox.arch` |

Your `.kbarch` designs live wherever you save them. Development builds keep their data in separate folders ending in `-dev` and show a **DEV DATA** badge.

## Offline and private

- KataBox Arch works fully offline. The only network requests are the AI review requests you start yourself, sent to the provider you configured (none at all with a local model or with AI off).
- No telemetry, no account, no update checks.
- AI review is opt-in: your own key or a local model, a preview of every request, and it never changes a score. Your key stays in the system keychain.

## Documentation

- [User guide](docs/user-guide.md) ([en español](docs/user-guide.es.md))
- [Problem authoring](docs/problem-authoring.md)
- [Pack authoring](docs/pack-authoring.md)
- [Calibration: every figure and its source](docs/calibration.md)
- [Known issues](docs/known-issues.md)
- [Packaging](docs/packaging.md)
- [Linux notes (WebKitGTK)](docs/linux-webkitgtk.md)
- [Changelog](CHANGELOG.md)
- [Privacy](PRIVACY.md), [Security policy](SECURITY.md) and [Contributing](CONTRIBUTING.md)

## Trademarks

Product names shown as component flavours belong to their owners; KataBox Arch is not affiliated with them.

## License

- Code: [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
- Problems, Guide and other content (`content/`): [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Third-party notices: [docs/third-party-notices.md](docs/third-party-notices.md); release builds bundle the full licence texts (`pnpm notices`).
