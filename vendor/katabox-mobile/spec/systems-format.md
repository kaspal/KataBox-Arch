# The format of Systems lessons

For whoever writes a lesson of Systems. What to write about is in `spec/systems-1.0.md`, section 5; how it should sound is in `docs/lesson-voice.md` and `docs/systems-voice.md`. Models: `caching` and `one-request`. `pnpm systems:check <id>` checks everything named here, `pnpm systems:show <id>` draws it.

A lesson is three files with the same id: `content/systems/runs/<id>.json` (what the simulator is asked), `scenes/<id>.json` (what is on screen) and `lessons/<id>.json` (the words). A lesson that measures nothing has no runs file.

## Working order

1. **The picture.** One sentence per step: what does the reader *see happen*? Each step changes something in the scene.
2. **The facts.** Read Arch's places named in the spec (`vendor/katabox-arch/content/`: `concepts/`, `samples/`, `patterns/`, `outages/`, `guide/`, `decide/`, `flaws/`, `problems/`, `estimation/`, `numbers.toml`).
3. **The runs**, until the numbers tell the story truthfully. If they do not, change the story, not the number.
4. **The scene**, drawn and looked at. Then the words, in both languages. Then the sheet again, sentence against picture.

## Runs

```json
{ "about": "In words: which system, which traffic, which times. Numbers named here may be used in the texts.",
  "traffic": { "shop": { "peak_rps": 1950, "duration_s": 60, "request_types": [ … ] } },
  "runs": { "before": { "design": …, "change": …, "traffic": "shop" }, "after": … } }
```

| Field of a run | What it is |
| --- | --- |
| `design` | A file of Arch without its ending (`"concepts/cache/no-cache"`, `"problems/news-feed/reference"`), or `{ "parts": { "app": "app:go instances=2", "db": "sql:postgresql service_ms=40" }, "wires": ["app>db:query"] }` |
| `change` | `{ "app": { "instances": 6 } }` changes settings, `{ "cache": null }` removes a part, `{ "db": "nosql:dynamodb" }` replaces or adds one |
| `wire`, `unwire` | More wires (`"app>cache:query"`), fewer wires (`"app>db"`) |
| `traffic` | `"normal"`, `"spike"`, `"kill_node"`; a test of an Arch case (`"outages/cache-stampede#incident"`); a name from `traffic` above; or a scenario of your own. `{ "use": "shop", "peak_rps": 6000 }` changes a shared one |
| `scenario` | Changes on top of an Arch case |
| `window` | `[20, 22]`: also measure only these seconds. Read as `run.window.p95`, `run.window.errors`, `run.window.db.busy` |

- `pnpm systems:parts` lists the kinds with their flavours; `pnpm systems:parts sql` the settings of one kind.
- `pnpm systems:sim <id>` runs the file and stores the results in it. `pnpm systems:try [file]` runs `shots-out/t.json` without storing.
- A scenario: `peak_rps`, `duration_s`, `traffic` (left out for a flat load, or `{ "spike": { "at", "for", "mult" } }`…), `request_types` (`id`, `share`, `route`, `key_space`, `key_skew`, `fanout`…), `chaos` (`[{ "flush": { "kind": "cache", "at": 20 } }]`, `kill`, `slow`…). Copy the form from a `sample.toml`, `outage.toml` or `problem.toml` of Arch. A `route` names roles: `"edge?"`, `"compute"`, `"cache?"`, `"datastore"`, `"datastore:write"`.

## Scenes

```json
{ "parts": { "users": { "kind": "client", "at": [0, 3.8] }, "app": { "kind": "app", "at": [3.8, 3.8], "name": { "en": "Shop", "es": "Tienda" } } },
  "wires": { "users-app": [], "app-db": [[3.8, 7]] },
  "states": { "calm": { "flows": ["users-app 1950"], "calls": [{ "at": "db", "t": { "en": "4% busy", "es": "4% ocupada" }, "c": "ok" }] } } }
```

**Places.** In Iso, `x` goes down to the right and `y` down to the left; in 2D, `x` goes right and `y` down. Neighbours stand 3.3 to 4 apart. A stage of 384 x 380 is filled best by a T, a square or a diamond with 3 or 4 parts on a side. Avoid rows longer than 4. Add `wide: { "parts": { id: [x, y] } }` only if landscape needs it.

**Parts:** `kind` (one of 42), `at`, `name` (at most 18 characters; `""` hides it), `gl` (another drawing: `phone`, `browser`, `device`, `office`, `mail`, `card`, `lock`…, see `src/stage/glyphs.ts`), `f` (another colour, seldom right), `size`.

**Wires** run at right angles, named `from-to` in the direction requests go; the list holds the corners. They never pass under another part or lie on each other.

**States.** What a step shows:

| Field | |
| --- | --- |
| `show` | Which parts are there (all if left out). New ones drop in, others leave |
| `parts` | `"db": "hot"` (red, in trouble: always with a callout that says so), `"down"` (grey, dead), `"empty"`, `"faint"` (not what this is about), `"new"`; or `{ "mood", "people": 1 to 9, "items": 0 to 8 (queue), "at": [x, y], "name", "kind" }` |
| `wires` | Only these. `"a-b dash"` is used sometimes, `"a-b dim"` not now |
| `flows` | `"users-app 1950"`: requests and answers, that many a second. More words: `ask`, `answer`, `fail` (drops off with a cross), `copy` (a square: data, events, jobs), `back` (against the wire), `slow`, `fast`, `big`, or a colour. Or one traveller: `{ "trip": ["users", "app", "db", "app", "users"], "stay": { "db": 0.9 }, "rest": 0.6, "oneway": true }` |
| `queues` | `"db": 7`: seven stand in line on the wire to `db`. `"db<app": 7` names the wire |
| `calls` | At most 3 callouts of at most 18 characters, `c`: `ok`, `warn`, `bad`, `note` |

A trip is best to explain a path; streams are best to show load. Use both in a lesson, not in one state.

## Words

`lessons/<id>.json`: `version` 1, `minutes`, `chip` (the technical name, optional), `title`, `line` (one line for lists), `facts`, `given`, `steps`, `sheet`, `quiz`, `notes` (for editors, never shown).

**Numbers.** Write a place instead of a number: `{before.p50}`, `{full.db.busy}`, `{full.window.p95}`, `{page.requests}`, `{num.rtt-same-az}` (Arch's `numbers.toml`) or the name of a fact. The unit follows from the name; `{run.rps|exact}` chooses another form (`ms s pct load usd n exact x bytes`). The same place works in callouts and cards.

```json
"facts": {
  "hits":  { "sum": "1 - full.db.rps / full.rps", "as": "pct" },
  "limit": { "arch": "content/guide/sql/guide.toml", "quote": "words that stand there", "v": 100 },
  "tls":   { "v": 1, "url": "https://…", "why": "RFC 8446" } },
"given": { "20": "the old price in the example" }
```

Any other number in a text must stand in `given` with its reason, or in the runs' input. 0 to 3 may count what is on screen.

**Steps** (6 to 8): `id`, `scene` (a state), `title` (34 characters), `body` (200), `tip` (110, only if it adds something), `short` (22, what the button before says after "Next:"), `metrics` (at most 3).

A card is `"full.p50 ok"`, `"full.db.busy bad"` (labelled with the part's name), or `{ "label": {…}, "from": "hello", "tone": "warn" }`. Tones: `ok`, `warn`, `bad`, `note`. Labels have at most 20 characters. Where nothing real is measured there are no cards; something counted on screen may be a card with `"text": { "en": "2 of 3", … }, "source": "counted on screen"`.

**One step asks**: `body` ends with the question, `ask` names the state shown while asking (it must not give the answer away), `predict` has 2 or 3 `options`, `answer` (from 0) and `after` (200). Vary which step asks: 3rd, 4th or 5th.

**Sheet:** `scene`, `idea` (120) with `ideaStep`, up to 4 `numbers` (`n` is a place without braces), `good` (2 to 4) and `bad` (2 or 3) with their own `goodTitle` and `badTitle` if "Good for" and "Not for" do not fit, 1 to 3 to `watch`, and links: `parts` (kinds), `lessons`, `topics` (ids of the app's algorithm topics that really fit), `practice`.

**Quiz:** exactly 4 questions with 3 or 4 answers `o`, the right one `a`, and `why`. They ask what follows, not what a word means. The right answer is not the longest, and its place varies. Wrong answers are what beginners really believe.

## Practice, blueprints, cards and guides

The words stand in `content/systems/practice/<id>.json` (or `blueprints/`, `parts/`, `choose/`). Runs and scenes stand beside those of the lessons, with a prefix: `task-<id>`, `blueprint-<id>`, `part-<kind>`, `choose-<id>`. All commands take the prefixed name: `pnpm systems:sim task-sync-email`, `systems:show`, `systems:layout`, `systems.mjs draw`. `pnpm systems:check sync-email` takes either.

Everything said above about runs, scenes, numbers, `facts` and `given` holds here too. Models: `practice/cache-stampede` (fix), `practice/sync-email` (weak), `practice/requests-a-second` (sum), `practice/first-steps` (check), `blueprints/link-shortener`, `parts/cache`, `choose/cache-or-cdn`.

**Shared fields:** `version` 1, `title` (34), `line` (70, for lists), `facts`, `given`, `notes` (for editors, one string), and `links`: `lessons`, `practice`, `blueprints`, `parts`, `guides`, `topics`. A link to something that is not written yet stays hidden, so name what fits, not everything. The first lesson of a practice is offered when it is solved.

**Places.** Keep the same parts in the same places in all states, so that a change is seen as a change. `"tap": false` on a part keeps it from opening its card. Values that are 0 are left out of flows.

### Practice

Shared: `kind`, `module` (the module it belongs to), `ask`: `scene`, `body` (170, ends with the question), up to three `metrics`.

| Kind | Fields |
| --- | --- |
| `fix` | 3 or 4 `options`: `t` (44), `scene`, `metrics`, `verdict`, `after` (190). Verdicts: `fixed` (exactly one), `helps`, `costs`, `same`, `worse`. At least one wrong option `helps` or `costs` |
| `weak` | `part` (the one at fault) and `wrong` (one text of 130 for every other part on screen: why it is not that one). `found`: `scene`, `body` (150), `metrics`. Then `options` as in `fix`. The scene of `ask` looks healthy and gives nothing away |
| `finish` | The scene has a part of the kind `slot`. `options` have `part` (a kind), if needed `t`, and the verdict `fits` instead of `fixed`. In the scene of an option the part stands where the slot was |
| `sum` | `vars`: `{ "users": { "of": [1000000, 3000000], "as": "n" } }`; `answer`: a sum over them and the `facts`; `as` (a format), `unit` (26), `whole` for things that come in pieces; 2 to 4 `steps` with `t` (130) and if it helps a `scene`; `why` (170). In texts `{$users}`, `{$answer}` and `{$= users*taps |n}`. The four answers are made by the app; the checker tries 1,000 sets of numbers |
| `check` | 8 `questions`: `q` (150), 3 `o` (70), `a`, `why` (160), `lesson` (whose scene stands over it). No scene of its own |

Every option **plays its own result**: another state, and numbers of its own run if there are cards. The same three cards in the same order everywhere, so that they can be compared. `after` starts with what happened on screen, then why. Be fair to the wrong options: they are what a sensible person tries first.

### Blueprints

`sizes`: five, each with `at` (`"100"`, `"10K"`, `"1M"`), `scene`, `title` (38), `body` (200: what changes and why), `tip` (120: one warning, or what can wait), and three `metrics`: traffic at the peak, machines, cost a month. Runs are named `s1` to `s5` (each size at its peak, without errors) and `old2` to `old5` (the design of the size before with this traffic). If the old design holds, `why` says what other reason the text gives. The `about` of the runs says how people become requests a second.

### Component cards

The id is the kind. `what` (110, one line), `chip` (a product everybody knows, optional), two or three `states`: `id`, `t` (16: "Without it", "With it", "It dies"…), `scene`, `body` (190), `metrics`. `use` (2 or 3 of 70), `skip` (2 or 3 of 70), `cost`, `set`, `tip` (190 each: what it costs you, what can be set, what to say in an interview).

### Which one?

`open` (the scene before an answer), `start`, `questions`: `{ id: { q (90), hint? (120), options: [{ t (60), to }] } }` with 2 or 3 options that lead to a question or an end, `ends`: `{ id: { title (38), scene, parts, because: [110, 2 or 3], price (150) } }`. One of the ends may be "neither". No way has more than four questions.
