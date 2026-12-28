# AI review eval set

How often "Review my design" finds a design's known flaw, and how often it raises a false alarm on a design
that is fine. Scores come from `ka_review::eval`; the AI never changes a score in the app, and this set grades
only the AI.

## The cases (`cases.json`)

- **13 flaw cases**: the Flaw Finder broken designs (`content/flaws/*/broken.kbarch`), sent with the flaw's
  story but not its symptom or explanation. Each names the issue a review must raise. A case is found when an
  issue of **high or medium** severity names one of the listed nodes in one of the listed categories.
- **5 reference cases**: the reference designs of five Set 1 problems, sent with the problem statement. Each
  names what a review must **not** raise as high severity, such as "the database is a single point of failure"
  on a design with a replica. Every such issue counts as a false alarm.

Every request is a design-only review in English, with no run and no Guide catalogue, so Guide links are not
graded. A review that fails (provider error, or invalid output after the repair turn) counts as a miss.

## Running it live (a maintainer step)

This sends real requests (one or two per case, 18 cases) to the provider you name, and costs tokens:

```sh
ANTHROPIC_API_KEY=… cargo run --release -p ka-review --bin ka-review -- eval --provider anthropic --model claude-sonnet-5-5
cargo run --release -p ka-review --bin ka-review -- eval --provider openai-compat --base-url http://localhost:11434/v1 --model llama3.1
```

In PowerShell (Windows), the key is set on its own line. This way it is asked for, so it does not stay in the command history, and it is
forgotten afterwards:

```powershell
$env:ANTHROPIC_API_KEY = Read-Host "API key" -MaskInput
cargo run --release -p ka-review --bin ka-review -- eval --provider anthropic --model claude-sonnet-5-5
Remove-Item Env:ANTHROPIC_API_KEY
```

Without the environment variable, the key comes from the keychain entry Settings › AI stored: a release build
(`--release`) reads the installed app's entry, and a debug build reads the development app's. The key is never
printed or written. Options:
- `--only flaw-cache-no-ttl,ref-chat` runs some cases.
- `--timeout 120` sets the per-request limit in seconds.
- `--record` replaces `recorded/` with the answers received.

The report goes to `results/<date>-<model>.md`: recall (flaws found out of 13), high-severity false alarms on
the 5 references, failed reviews, tokens, and one line per case.

## Offline (CI)

`cargo test -p ka-review --test eval_offline` checks that the cases match the content (every flaw design is a
case, the nodes exist, the references are Set 1–2) and scores `recorded/` through the real parser, validator
and scorer. No network.

The answers in `recorded/` are **hand-written stand-ins** in the model's output format: the run that built this
set never called a real provider. They are written to exercise the scorer: 11 of 13 flaws found (two near
misses: the right node in the wrong category, and the wrong node) and one false alarm. After a live run with
`--record`, update the expected numbers in `tests/eval_offline.rs`.
