# KataBox Arch

<img src="apps/desktop/src-tauri/icons/128x128.png" alt="" width="96" height="96" align="right">

**System design practice for your desktop, LeetCode style.** KataBox Arch is a free, open-source, offline playground for system design. You drag real components onto a canvas (PostgreSQL, Redis, Kafka, NGINX, S3 and many more, by their real product names), wire them, and run a deterministic traffic simulation that animates every request. Then you submit, and hidden tests judge your design against the problem's targets for latency, availability and cost.

[Leer en español](README.es.md)

> **Status:** version 1.1.0, Windows only. Download the installer from the [releases page](https://github.com/kaspal/KataBox-Arch/releases), or [build it from source](#build-from-source). Linux is planned. KataBox Arch is the sister project of [KataBox](https://github.com/kaspal/katabox), offline coding practice.

## Features

- **42 component kinds in 163 product flavours:** clients, DNS, CDNs, load balancers, API gateways, app servers, queues, streams, SQL and NoSQL databases, caches, object storage, search, model inference, vector stores, warehouses and lakehouses, among others. Regions, availability zones, autoscaling groups and sticky notes frame the design, and the wiring rules explain every connection they refuse.
- **170 problems in three tracks:** Core (90, in Sets 1–6, from a URL Shortener to a Core Banking Ledger Across Regions), AI systems (40) and Data engineering (40). 54 easy, 62 medium and 54 hard. Each has a brief with targets, visible and hidden tests, three hints and an editorial.
- **340 "what if" twists:** every problem has two (ten times the traffic, a lost Region, half the budget, an EU data rule, a provider outage, a sharper test). They open once you solve it and start from your design.
- **Story mode, from 100 users to 100 million:** one link shortener over 8 chapters, each starting from your design of the one before, with a lesson before it and a game day after it.
- **12 game days:** live incident drills. Something fails at a moment you don't know; watch the alerts, follow the runbook and mitigate while the clock runs. Scored on time to act and recover, failed requests and cost, with a timeline and exact replays.
- **20 outage replays:** watch a real kind of incident (a retry storm, a cache stampede, split brain, a bad config push) unfold step by step, then fix it and submit the fix. Each links to real public postmortems (39 in all).
- **13 "Find the flaw" drills:** designs that look fine and pass a normal day, each with one flaw a test exposes. Three begin with **Which one?**: pick the part that can't be lost.
- **The simulator:** deterministic, with requests drawn as they travel and each part showing its load. Ask **What if** while it runs: a part dies, slows down or is emptied, or the traffic triples. It models failover, replication lag and stale reads, client retries and timeouts, circuit breakers, load shedding and autoscaling. **Find breaking point** finds how much traffic a design holds, and costs come from cited list prices.
- **The judge:** hidden tests for spikes, dead nodes and hot keys; a score out of 100 for correctness, cost and latency headroom; press any test in the results to watch it on your design, a failed one from just before it broke, hidden ones included; once solved, **Compare with reference**; and a cost vs latency chart of every run you submit, against the reference and naive designs.
- **What would a reviewer ask?** After Submit the app switches the parts of your design off, one at a time, and asks about those that hurt; a click plays that very run. 357 more questions, written one by one, ask what each problem hides and no test shows. They never change a score.
- **Strict mode:** in 169 problems, once solved, every part is lost once and the design still has to pass within the budget.
- **"Same SLO, half the cost":** 75 problems have a cost challenge that unlocks once you solve them: pass every test again on half the reference's budget (or 20–45% less, where half can't be done).
- **80 lessons in 13 modules**, from one request to a system in three regions: a living picture that changes with every step, a question before the answer, a cheat sheet and a short quiz. Every number on them was measured by the simulator, and most open in the Sandbox with their design and traffic.
- **Practice that plays:** 20 times **Fix the incident**, 20 times **Find the weak point**, 15 times **Finish the design** (every answer shows what it does, wrong ones too), and a quick check for each module.
- **Grow a system:** 16 whole systems at five sizes on a slider. See what is added, what leaves, and why.
- **Samples:** 37 played walk-throughs that build a design step by step with live traffic, call out the number that changed, explain terms as you read and end with a two-question check.
- **Learn:** one page with your next lesson and everything that teaches; the Component Guide (42 entries, each opening with an animated concept card), **Parts at work** (how twelve parts behave, in small moving pictures), 10 patterns, 12 decision guides, a glossary of 62 terms and a numbers cheat sheet of 43 figures.
- **Practice:** 8 learning paths, 156 quiz questions, and spaced review of every question you miss, 416 back-of-the-envelope estimation drills with a trainer that shows how far off you were and the worked answer, numbers flashcards in a daily mini-deck, an interview mode with a timer and a debrief, and badges. **Daily kata:** one problem, one twist and one estimation a day, with an optional clock and a streak; timed estimation drills; and **re-solve reminders** that bring solved problems back on a spaced schedule.
- **One living picture:** every design in the app is the same moving diagram, from the side (Iso) or from above (2D), and you can edit it in both. A ball is a request, a ring its answer, a cross a failure. Paper, Ink and Blueprint themes; a **sequence view** of the way one request takes, with the time of each step.
- **Check while you edit:** after each change the app tries a normal day, shows how busy each part is and says what breaks first. It stays silent in interviews, cost challenges and class assignments.
- **AI review (optional, off by default):** **Review my design**, **Explain my design** and an **AI interviewer**, with your own Anthropic key or a free model on your computer (Ollama, LM Studio). A preview shows exactly what is sent, only when you press a button, and the AI never changes a score.
- **Write your own problems** in the app and check them like built-in ones, then share them as packs. **Problem packs:** share problem sets as `.kbpack` files. A pack holds only text and designs, and every import is checked first (checksums, sizes, markup) and judged before anything is installed.
- **Classroom mode:** assignments and hand-ins as files; the teacher's app judges every handed-in design again. No server, no accounts.
- **Export:** a design document (diagrams, requirements, measured numbers, costs, risks) as Markdown or PDF, PNG and SVG images, a WebM video of a run, Mermaid diagrams, the Guide printed to PDF or print-ready HTML, and a share link that the web viewer plays and edits in the browser (an edited design goes into a new link).
- **Import a `docker-compose.yml`** as a starting design, drop a `.kbarch` on the window to open it, or open a problem or sample from a `katabox-arch://problem/<id>` or `katabox-arch://lesson/<id>` link.
- **Accessibility:** keyboard wiring, high contrast, reduced motion, and colours that always come with an icon or a label.
- **Three interface languages:** English and Spanish, including every problem, hint and Guide entry, and Brazilian Portuguese for the app, every problem, hint, editorial and twist, the game days, the story, the samples and the decision guides. The 80 lessons and their practice are in English and Spanish.

## Screenshots

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-ink.png">
  <img src="docs/images/home-paper.png" alt="Home: a small system at work with requests and answers on its wires, the problem to continue, and what to do next">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/solve-ink.png">
  <img src="docs/images/solve-paper.png" alt="Solving a problem in 2D during a run: the library, the design with the load of each part, the panel with the latency line, and the goals">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/watch-iso-ink.png">
  <img src="docs/images/watch-iso-paper.png" alt="The same run in Iso: solid parts, requests as balls, answers as rings, messages as capsules">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/lesson-ink.png">
  <img src="docs/images/lesson-paper.png" alt="A lesson: the living picture with the numbers of this step, and beside it the text, the steps and the design to open in the Sandbox">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/guide-ink.png">
  <img src="docs/images/guide-paper.png" alt="A Component Guide entry: the part at work, when to use it or skip it, and what you can set">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/results-ink.png">
  <img src="docs/images/results-paper.png" alt="Results after a submit, beside the design: the tests with what broke, what to try, and the score">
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

Builds are not code-signed, so Windows SmartScreen may show "Windows protected your PC" when you run an installer. Click **More info**, then **Run anyway**.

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
