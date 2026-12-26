# ADR 0033: AI review architecture (A9)

## Context
KataBox Arch grades a design with a deterministic simulator and judge. Learners also asked for the kind of feedback
an interviewer gives: what's weak, why, and what to ask next. A large language model can give that. But the app is
offline-first, has no telemetry, and the judge must stay the only source of a score. The plan sets hard stops on any
CSP or capability change, on any network request the user didn't start, and on any path where an API key could
reach storage, logs, errors, IPC or screenshots.

## Decision
- **Opt-in and off by default.** Settings › AI starts on "Off". Nothing in the app calls a provider until the user
  chooses one and presses a button that sends a request. Nothing runs at startup or in the background, and a test
  asserts that opening the app makes no connection.
- **Four features, all user-started:**
  - **Review my design:** a summary, strengths, issues by severity with node chips and Guide links, a four-area
    rubric labelled "AI opinion", trade-offs, and three follow-up questions with short threads;
  - **Explain my design:** an overview, a stepper per request type that marks cards (and hops in the sequence
    view), what happens at peak, and things to look at;
  - **the AI interviewer** (ADR 0036);
  - the debrief after an AI interview.
- **The AI never changes a score.** The judge, the simulator and `content.db` problem data are untouched. Every AI
  panel carries "AI opinion. It never changes your score." The rubric is drawn apart from the judge's score, never
  inside it.
- **A new crate, `crates/ka-review`**, holds everything that isn't storage or UI:
  - the two providers (ADR 0034);
  - keys;
  - the payload builder;
  - the output contract (ADR 0035);
  - the versioned prompts in `content/review/*.v<n>.md`, checked by `ka-pack validate`;
  - prices;
  - the eval set (`ka-review eval`).
  It knows nothing about `user.db`, Tauri or file paths. ka-app calls it, and ka-pack uses its pure prompt checks.
- **Requests leave from Rust**, never from the webview, so the CSP and the capabilities are unchanged. The UI calls
  typed commands (`ai_preview`, `ai_run`, `ai_cancel`, `ai_followup`, the interview commands, `ai_config`,
  `set_ai_key`, …) through the generated bindings.
- **What is sent is shown first.** Before the first request of each feature, a preview shows the exact JSON body
  the provider will receive, the endpoint, the model, an estimate of the input tokens, the output cap, and (for
  Anthropic) "at most $x". One setting turns the preview off for every feature.
- **What is sent:**
  - the problem brief in the app language;
  - the design, without positions, viewport, file name or design id;
  - and, when there is one, the run. In Solve this is the stored submission; in the Sandbox it is the Run panel's
    summary, validated in Rust. Hidden tests send only their name and verdict.
  File paths, the OS user name, `user.db` history, other problems and the key are never sent; each has a test.
- **Storage:** `user.db` migration `0012_ai.sql` holds responses (cached by a key over prompt version, provider,
  model, design hash, problem, run, language and feature), follow-up threads, interviews and per-model token
  counts. AI history travels in progress exports and backups (`katabox-arch-export/v2`; v1 still imports).
  `.kbarch` files and share links never carry AI data.
- **Development only:** a fake provider with scripted answers and error scenarios exists only in debug builds. A
  release test proves it is absent.

## Consequences
- With AI off, the app behaves exactly as 0.6.0. The I3 interview mode and its tests are unchanged.
- The app has a network path for the first time, but only through `ka-review`, only on a click, and only to the
  provider the user configured.
- Answers are opinions and can be wrong. The UI says so, and the eval set (`crates/ka-review/eval/`) measures how
  often reviews find known flaws and raise false alarms.
- Prompt changes need a new version file (`*.v2.md`), which also invalidates cached answers.
