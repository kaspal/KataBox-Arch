# ADR 0039: The quiet check

- **Status:** accepted (V3 of the 1.0 facelift, 2026-12-26)
- **Relates to:** ADR 0038 (editing in two views)

## Context

Until 0.7.0 a design said nothing about itself until it was run. The new editor shows how busy each part is on a normal day, and
one tip ("what breaks first"). Both must be true, must never slow the user down, and must never give a problem's answer away.

## Decision

- **Rust measures and decides** (`ka-app/src/quiet.rs`). A design runs once through the ordinary simulator, 30 simulated seconds of
  normal traffic with a fixed seed. Out come the load of each part, the cost and the busiest part. It writes nothing: no attempt,
  no score, no daily clock, and it never touches a live run.
- **Tips are a short list of pure rules over measured facts,** tried in this order: a part above its limit (85% busy); a slow call the user waits
  for (400 ms); a busy store (50%) that answers reads with no cache; a single copy whose loss makes at least half of the requests fail (this one is
  measured by a second run without it). A rule gives its fact with its number, and where there is one, the whole changed design. No
  rule fits: no tip.
- **The UI only decides when to ask** (`solve/quiet/`): one second after the last edit that the simulator would notice. Moving a part or
  writing a note asks nothing. A new edit stops the running check. The button applies the changed design as one undo step.
- **Where it stays silent:** in an interview and an AI interview, in the cost challenge of a solved problem, on a problem that a
  student's class was given, and while a live run shows its own numbers. Until the list of assignments has loaded it is silent too. On any other problem it
  shows the loads and the plain fact about the busiest part: no tip, no button. The problem's first visible test without an incident is the traffic.
- **A setting turns it off** (`canvas.quiet`, on by default).

## Consequences

- On the largest shipped design a check takes about 45 ms in a release build, so one second of rest is enough. If the
  simulator gets slower, lengthen the rest, not the user's wait.
- The limits are constants beside the rules, with their tests. They are teaching limits, not the judge's: the judge does not read them.
