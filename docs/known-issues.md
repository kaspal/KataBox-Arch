# Known issues and limits

What KataBox Arch doesn't do yet, or does in a simplified way. The simulator's own simplifications are listed in
[ADR 0006](adr/0006-simulation-model.md); each problem's editorial has a "What the simulator leaves out" section where
it matters.

## Not built yet
- **AI review and Explain my design** arrive in M4. The buttons say so; the AI will never change a score. (Interview
  mode is built: it is timed and scored on a fixed rubric, with no AI.)
- **GIF export** is planned; WebM video, images (SVG, PNG) and Mermaid work.
- **PDF printing** works on Windows only for now. On Linux, use **Save print-ready HTML** and print it from a browser.
- **The print layout** leaves out the concept cards, the simulator tables and the quizzes (they need the app).
- **WebM records in real time** (a 30-second clip takes about 30 seconds) and stops if the window is hidden. Web
  views without `MediaRecorder` (WebKitGTK on Linux) can't record it; the menu says so.
- **Saved WebM files carry no duration:** browsers' `MediaRecorder` doesn't write one, so some players show the
  length as unknown and seek roughly. The video itself plays normally.
- **Exported images name their fonts but don't embed them;** another computer shows them in its own fallback fonts.
- **The in-app problem editor** offers presets only:
  - routes: read, write, queued work, file download, model call;
  - tests: normal, spike, a card killed or slowed, a Region lost.

  Custom routes, traffic curves and several failures in one test need a hand-written problem folder and `ka-pack`
  ([pack-authoring.md](pack-authoring.md)).
- **Game-day mitigations** are a fixed menu per drill:
  - end a failure (rollback, restart, failover, fallback);
  - scale a kind of card;
  - shed traffic.

  Feature flags and client-side fixes such as reconnect jitter aren't in it.
- **Classroom names aren't identities:** a hand-in carries the name the student typed, and a newer hand-in from the
  same name replaces the older one. Classroom data and game-day results aren't part of a progress export.
- **Story chapters each test their own change.** Chapter 6, for example, doesn't test chapter 5's lost Region
  again.
- **Linux builds** are configured but not yet built or tested (they need a Linux host).
- **Automatic backups run when the app starts** (when one is due) or on **Back up now**; there is no backup on exit
  yet. Progress exports and backups leave out recent files and installed packs (they hold paths and files of this
  computer); reinstall packs from their `.kbpack` files.

## Languages and sharing
- **Brazilian Portuguese** covers the app, the lessons and their checks, the concept cards, the decision guides and the glossary. Guide
  prose, problem statements, hints and editorials are shown in English when the app is in Portuguese.
- **The web viewer** that opens share links is built but goes live only once the project's GitHub Pages site is
  turned on; until then a copied link opens a "not found" page.
- **The run comparison** in Results looks back one submit on the same problem and is kept only until the app closes.
- **Run length** (60, 120 or 300 s) applies to Sandbox runs; problem tests keep their own length.

## Simplified on purpose
- **docker-compose import** reads `services`, `image`, `deploy.replicas`, `depends_on`, `links` and merge keys
  (`<<`); networks, volumes, ports, environment and profiles are ignored. Only the first YAML document is read, and
  keys that are anchors, aliases or structures are refused.
- **Packets per partition:** a stream hands out one message per partition at a time across the whole stream, so a
  single hot key can't overload one partition.
- **Batching** isn't simulated: counters and log shippers handle each message separately.
- **Per-provider isolation:** external providers aren't cards, so a separate queue and pool per provider can't be
  routed (Webhook Delivery's editorial explains).
- **State inside app servers** (in-memory sessions) isn't simulated.
- **DNS caching:** every request is counted as a DNS query, so designs with a DNS card cost more than they would.
- **Request-billed services** (Kafka, pub/sub, SQS, S3, DynamoDB, DNS) dominate some Set 2 budgets; the figures follow
  the registry's per-request prices.
- **Fonts in PNG exports** fall back to system fonts (an SVG drawn as an image can't load the app's fonts).

## Packs
- Packs are **unsigned**. The import preview says so and shows the SHA-256; install packs only from people you trust.
- Pack tests are limited to 120 s each, so a few built-in problems (with 150 s tests) can't be repacked as they are.

## Limits the problems state
Some problems ask you to keep a rule the simulator can't check yet; their statements say so.
- **Hosted model limits are per card:** a second card for the same account would get its own `rpm` and `tpm`. The
  statements forbid it.
- **A CDN copy is never counted as a stale read**, so a CDN's freshness is a stated rule (Election Night).
- **Bytes in transit aren't modelled:** large downloads cost one request each, so Large File Transfer Links teaches
  direct transfers through the work around them.
- **The latency histogram tops out near 66 seconds**, so very long waits (a million-person sale) are scaled down and
  the statements say how.
- **Residency is checked where data is stored, not where it is processed** (Privacy-Safe Aggregates).
