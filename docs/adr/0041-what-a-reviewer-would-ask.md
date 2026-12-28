# ADR 0041: What a reviewer would ask

- **Status:** accepted (1.1, 2026-12-27)
- **Relates to:** ADR 0007 (the judge), ADR 0011 (packs), ADR 0039 (the quiet check)

## Context

An accepted design can still have one load balancer that takes the whole system with it, or no load balancer at all. The tests of a
problem look at a few incidents, and the simulator shares requests out between the copies of a card by itself. A good reviewer asks
about both, and about things no simulator shows: two users at the same moment, a repeated request, a deleted link. 1.1 asks these
questions after Submit. They are questions, never faults, and they never change a score or a verdict.

## Decision

### The part is really switched off (`ka-judge/src/losing.rs`)

- **The run:** the problem's first visible test without an incident, with that test's own seed and simulator options, and the part gone
  after a third of it (20 of 60 seconds). The same design always gives the same numbers. Nothing is stored.
- **Which parts:** every card that exists once. What each kind means is data in `ka-core/src/loss.rs`:

| Kinds | What "gone" means |
| --- | --- |
| `sql`, `vector`, `ratelimit` | One machine: the card dies. A second one is a second card. |
| `lb`, `gateway`, `ws`, `waf`, `idp`, `app`, `micro`, `worker`, `infer`, `batch`, `media`, `coord`, `warehouse`, `tsdb`, `dbproxy`, `graph`, `streamproc`, `mqtt`, `connector` | `instances` copies. With one, the card dies. |
| `cache` | `nodes`, each with a part of the keys. With one, the card dies. |
| `nosql`, `search` | They say how many copies of each record they keep. With one, the card dies; with more it is **left out**: the card is a cluster that repairs itself, and the simulator has no honest picture of one of its machines dying. |

- **Left out, with the reason the user sees:** the client; what a provider runs on many machines and nobody can double (`external`, `dns`, `cdn`,
  `object`, `lakehouse`, `serverless`, a model behind another company's API); brokers (`queue`, `stream`, `pubsub`, `dlq`), whose card stands for a cluster
  that keeps its own copies; and cards no request goes through (`scheduler`, `autoscale`, `metrics`, `logs`, `tracing`, `config`, or any card the calm run never used).
- **What counts as failing:** the share of failed requests. Work in the background that is never done *because of the loss* counts too
  (compared with the calm run): without this, the only worker of a system would look harmless, since no user sees an error. Lost messages count where the
  problem limits them.
- **What may fail:** what the problem writes down for its own tests in which a part dies (`kill`, `partition`, `spot`): their `error_rate`, or
  1 − `availability`. With several, the strictest that is not 0. Otherwise 2%. A test that only inherits the problem's everyday limit does not count:
  noticing a dead part takes 2 to 4 seconds, so an everyday 0.1% would make every loss a failure.
- A design that survives brings no question about that part. The others come worst first.

### One copy dies (`ChaosEvent::LoseCopy`)

`kill` takes a card with all its copies, and keeps that meaning for all content and packs. A new incident takes one copy. It has **no written form**: no problem,
pack or command can ask for it, only these checks. A run without it is the same, byte for byte, as before it existed.

- **In flight:** what the copy was working on, what waited in its share of the queue, and what waited there for a call fails. Which requests those are comes from
  hashing their place in the run; no random number is drawn. A worker's messages come back when their lease runs out, as after a crash.
- **Noticing:** the copy's share of new requests still goes to it, and fails, until two health checks have missed it (2 to 4 seconds). Then the others do the work with
  the capacity they have. Nothing replaces the copy during the test; an autoscaler may add one, as for any other load.
- **Caches** lose the keys of one node. Those keys fail until the loss is noticed, then the rest take them over, empty; with modulo hashing nearly all keys move.
- **Coordination** (`coord`): the worst case, the leader is gone. Nobody answers for one election, and a pair has no majority any more.
- **Connections** (`ws`, `mqtt`): the copy's share drops and reconnects. **Batch** tasks and **stream processing** start again as after a lost machine.
- A card with one copy dies whole, exactly as with `kill`.

### The missing load balancer

Following the clients' own requests (`http`, `grpc`, `ws`), also through a firewall or a rate limiter: do they reach one server card (`app`, `micro`) with several copies, or
several server cards, with nothing that spreads them? Then the question is "What spreads the traffic?". Copies count when they are the product's own number too, and an autoscaled card
counts as several. These spread by themselves and are never asked about: `lb`, `dns`, `cdn`, `gateway`, `ws`, `serverless`, `external`, `object`, `idp`, `mqtt`, `queue`, `stream`, `pubsub`.

### The questions of a problem (`review.toml`)

- Two to six per problem (`ka-core/src/asks.rs`), in English, Spanish and Brazilian Portuguese: the question, a short name, one line for the picture, the answer (two to four
  sentences), and one to three labels that point at a kind of part or at a card's id. A design without that part shows no label.
- They are `docs` rows (kind `asks`) in `content.db`, so its schema stays and installed packs keep opening. Packs may bring the same file. A pack without it shows only
  measured questions. An older app ignores the file.
- The answers stay in Rust until the problem is solved.
- The content build refuses a file that is incomplete, too long, points at a part the reference lacks, or repeats another problem's question.

### The tab (`ka-app/src/asking.rs`, `solve/ask/`)

- The results get "Tests" and "Questions". They always open on the tests. Three questions at once, the rest behind a button: two about the design, then one of the
  problem's own, so the first three are never all of one sort.
- A click plays that very run on the user's design. A question of the problem, or about a missing load balancer, plays the calm day.
- **Answers** ("My hosting does this", "I accept the risk", …) live in `user.db` (migration 0014) under the problem and a fingerprint of what the simulator reads, so moving or
  renaming a card keeps them and another design asks again. "Answer read" belongs to the problem. They travel with export and import (format 4) and can be taken back.
- **Before the solve** Rust sends the questions alone: no measured number, no answer, no label. The replay of a loss is refused too (`review_locked`).
- **Silent** in interviews, AI interviews, assigned work, and wherever Rust has nothing to ask: drills, outage replays, story chapters, growing systems and game days
  have no Submit of their own or hide their own fault. A try at a cost challenge is judged in the brief and never opens the results, so nothing is asked there; the results of an
  ordinary submission keep their questions while a challenge is still open, because no question says how to spend less.
- A twist shows the measured questions only: the answers of its base problem quote the base problem's numbers.

### Strict mode (`strict` in `ka-judge/src/losing.rs`, `StrictPanel.tsx`)

- **The rule:** every part on the list above is lost once, each in its own run. A card that exists once dies; a card with several copies loses one. A second load balancer drawn as
  its own card is a part of its own. Cards that are left out are shown, with the reason. The design must survive every loss (the same "survives" as the questions) and pass the
  problem's ordinary tests, the budget included.
- **Offered** once the problem is solved, and only where a design is known that passes: `content/problems/<id>/strict.kbarch`. `ka-pack strict --write` searches one, starting from the
  reference and the half-cost proof: a second copy of each part that dies, then more copies where an ordinary test breaks, then the cost search's moves until it fits the budget.
  `validate --run` checks every proof. `content.db` only says that one exists (a `docs` row of kind `strict`); the proof itself never leaves the repository, so the app cannot show it.
- **The badge** is earned from progress like the others (I6): `user.db` keeps when a problem's strict mode was first passed and the tries (migration 0015), nothing about badges. A later design that dies
  takes nothing away. It shows on the result, in the problem list and in Progress. The score, the submissions and the attempts never change.
- Twists don't offer it: their limits differ and no proof exists for them.

### "Which one?" (`ka-core/src/flaw.rs`, `practice/FlawPage.tsx`)

- Three drills (one front door, a bored database, two zones) start with a question: which one part can this design not lose? The list and the picture are the same choice. A pick is
  switched off in a real run of the drill's calm day, and every number on the page is measured when the content is built (`ka-pack flaws`).
- `flaw.toml` gets an optional `[which]` table; a drill without it works as before. The build refuses one whose answer survives, whose other parts don't, or whose repair doesn't hold.
- The answer stays in Rust until it is picked. The button hands in the repaired design to the ordinary judge, so the drill counts as fixed exactly like a repair in the editor.
- The new drills have Brazilian Portuguese texts. The ten older ones keep the languages they had.

## Consequences

- One more run per part, in the background after Submit, four at a time. The result never waits for it.
- "Survives" has one meaning for the questions and for strict mode.
- The simulator's own sharing between copies stays as it is. Changing it would change stored results.
- NoSQL, search and brokers are skipped, not proven safe. The app says so instead of calling them fine.
