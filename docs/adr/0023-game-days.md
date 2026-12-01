# ADR 0023: Game days (N7)

- Status: accepted (N7, 2026-11-30)

## Context
The outage replays (M10) show what went wrong and how it was fixed. N7 adds game days, where the player is the
on-call engineer: a design runs, something fails at a moment they don't know, alerts fire from its metrics, and they
must find and mitigate the failure while it happens. The simulator is deterministic and has no mid-run controls
beyond pause, seek and speed. The question was how to make live mitigation possible without giving that up.

## Decision
- **A mitigation is a change to the scenario from a moment.** A drill is an outage's design and traffic plus hidden
  incidents (chaos events placed at an onset drawn from the drill id and a seed) that last until mitigated. When the
  player picks a mitigation at the clock's second `t`, the drill is simulated again from 0 with that change, so
  everything before `t` is identical (same seed, same events). There are three kinds:
  - `end`: one incident ends after a delay (a rollback, a restart, a failover, a switch to the fallback). This sets
    the event's `for`.
  - `scale`: a kind of card runs `x` times its instances after a boot delay. This uses the new `scale` chaos event.
  - `shed`: a share of the traffic is turned away, optionally for a time. This uses a `traffic` event, and the shed
    requests count as failed in the score.

  Any play replays exactly from its seed and its list of `(second, mitigation)` actions.
- **Engine addition: `ChaosEvent::Scale { target, x, at }`.** The selected cards run `x` times their instances from
  `at`, by the same path autoscaling uses (servers per lane, the time integral for billing). An autoscaling group
  keeps an operator's scale-out as a floor. The event is never used by existing content, and when it isn't used the
  run is unchanged: the goldens and the guard are byte-identical. Tests are in `crates/ka-sim/tests/n7.rs`: the run is
  the same up to the moment and relieved after it, the extra instances are billed, `x = 1` changes nothing, the result
  is deterministic, and the autoscaler keeps the floor.
- **The score has 100 points:**
  - 25 for acting fast (the first action from the onset: full under 10 s, none after 60 s);
  - 35 for recovering fast (5 s in a row under the drill's error limit, and under its p95 limit when it has one: full
    under 20 s, none after 120 s);
  - 30 for few failed or shed requests after the onset (none at 30%);
  - 10 for the cost against the outage's budget.

  Alerts are rules over the per-second series: error rate, p95, the busiest card of a kind, or a kind being down,
  each for N seconds in a row.
- **Content:** `content/gamedays/<id>.toml`, English and Spanish (ADR 0014), checked by `ka-pack`:
  - structure: the outage exists, the onset fits, every mitigation is real, there are at least 3 mitigations
    including decoys, and the alerts watch kinds the design has;
  - `--run` and `ka-pack gameday`, on 20 seeds: doing nothing leaves the drill broken (it never recovers, under 40
    points), and the drill's `solution` applied 10 s after the onset recovers it with 70 points or more.

  Drills are stored as `gameday` docs rows embedding the outage's problem and design, so `content.db`'s schema is
  unchanged. There are 12 drills, drawn from the outage replays' failure modes. Where an outage couldn't make an
  honest drill (its harm was latency only, or the real fix isn't in a menu), another outage's failure mode was used
  and the report says so.
- **Storage:** `user.db` migration 0010 adds `gameday_results` (drill, seed, actions, score parts, finished_at). It is
  kept for the best score, the list of past plays and replays.
- **UI:**
  - `/gameday` (from the outage Replays page and the command palette) and `/gameday/$id`;
  - a briefing; a live dashboard (error rate, p95 and requests charted up to the clock, the busiest card of each
    kind, alerts); the runbook; the mitigation menu; pause and 1×–8× speed;
  - at the end, the score and a timeline: the onset (revealed only now), alerts, actions and recovery;
  - past plays replay read-only.

  The clock paces the reveal in the UI only. Every number comes from Rust. Strings are in English, Spanish and pt-BR.

## Consequences
- Re-simulating from 0 on each action costs a full run (a second or two for a 2–3 minute drill). It keeps the engine
  free of mid-run state changes and makes replays exact.
- The menu is the model: a drill can only teach a fix that is one of `end`, `scale` or `shed`. Feature flags and
  reconnect jitter are not in it. The real fixes from the replays (staged rollouts, jitter, circuit breakers) stay in
  the replays and problems.
- Simulator quirks the drill authors found are listed in the N7 report. Among them:
  - errors counting retries above 100% in a second (clamped in the score);
  - p95 reading 0 when nearly every request fails;
  - a returning cache refilling and expiring in a wave.
