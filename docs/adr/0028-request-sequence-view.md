# ADR 0028: Request sequence view (F2)

## Context
The canvas shows where requests can go, and the run shows load on every card. Neither shows the order one request
takes through the design, or where its time goes. A sequence diagram answers both, and it has to come from the
simulator: the UI can't work out routes itself (CLAUDE.md: the wiring and the routes live in Rust).

## Decision
- **Hop recording in the engine (`Engine::set_hops`), off by default.** When on, every hop adds its network latency to
  a total per (request type, from, to), and every service that ends adds its time at the card (from arrival to the end
  of service: queue and service). A request carries its own list of hops until its type has a sample path; the first
  request of each type to succeed (answer sent, or async work complete) gives that path. A fan-out copy carries the
  hops before it. Recording reads the run and never changes it: no random draws, no events, no effect on any count.
  A test runs a design with and without recording and compares the results.
- **The same run as the editor.** `request_sequence` takes the design and the run the editor would play: a visible
  test (its judged seed and options) or a Sandbox preset (the fixed Sandbox seed). It replays that run headless with
  recording on, so the numbers belong to the last run of that test on that design. Hidden tests are allowed, as in live
  runs: lessons play them, and the view shows paths and mean times, never the test's chaos. That is no more than a live
  run of the same test already shows on the cards and in Metrics. Exports stay stricter (A7) because they leave the
  app.
- **What it returns:** per request type, the sample path as hops between design node ids, each with its mean network
  latency and its mean time at the card it reaches over the whole run (none when no request of the type was served
  there, as on a cache hit). A type with no successful request has an empty path.
- **Drawing it:** the UI lays the path out as a sequence diagram on the stage's 2D vocabulary (cards as lifeline
  heads, solid calls, dashed answers, time bars on lifelines). A synchronous call's answer is drawn when its caller
  makes its next call or the path ends; publish, consume and work after the answer get no answer arrow. The same hops
  are listed as text under the drawing for screen readers.
- **Where it shows:** a "Sequence" button in the run controls (problem page and Sandbox) and in the lesson player for a
  step with a run.

## Consequences
- The view costs one more run of the test, on demand. Release builds run a test in about a second; the dialog says it
  is replaying.
- A path is one request, not a distribution: a cache hit and a miss are different paths, and the view shows whichever
  succeeded first. The per-hop numbers are means over every request of the type that took that hop.
- `RunResult` and every golden stay as they were: recording lives outside the result.
