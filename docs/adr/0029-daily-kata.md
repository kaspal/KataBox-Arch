# ADR 0029: Daily kata, timed drills and the daily streak (F3)

## Context
Practice is open-ended: a user picks what to do. A small fixed set each day, the same for everyone, gives a reason to
come back and something to talk about. A clock turns it into interview practice.

## Decision
- **The pick (`ka_core::daily::kata`):** one built-in problem, one twist of another problem and one estimation drill,
  chosen by a fixed hash of the local date over the content in id order. No randomness and no clock: the date comes in
  from the UI. Everyone with the same content and date gets the same kata, and it holds all day.
- **Done:** a part is done by an Accepted submission on that local day, for the problem or the twist, or by an
  estimate within its band. Submission and estimate times become local days with the UI's `getTimezoneOffset`, as in
  ADR 0027. The kata is done when every part is.
- **Kept in `user.db` (migration 0011, `daily_days`):** the day a kata turned done, with what it asked for (a later
  release with more content picks differently, so the row keeps the pick) and, when timed, the clock's time. The app
  asks for today's kata after every submission and estimate, even with no page showing it, so a kata that turns done
  is kept.
- **Streak:** days in a row with a kata done, ending today or yesterday. Before 0.6.0 the streak counted days with any
  submission; the plan asks for days with a daily done, so Home and Progress now show that. The old `activity_days`
  table stays and still fills; nothing reads it for the streak now.
- **Timed:**
  - *The kata:* an optional clock with a 60-minute target. It is wall time in the UI only (the simulator and the judge
    never see it). It keeps running while you solve and shows as a chip on every page. When the kata turns done, its
    time is kept: the first time, or a faster one.
  - *Estimation drills:* a "Timed" switch gives each drill 90 seconds. At zero the drill closes without an answer (none
    is recorded or revealed) and can be tried again with a fresh clock.
- **Where it shows:** a Daily kata page (`/daily`) with the three parts and the drill answered in place, a Home card,
  and a command-palette entry.

## Consequences
- `daily_days` isn't in the progress export (format v1 is strict, and a new section would need a v2). Moving to
  another machine keeps every submission and estimate, but not the daily streak. This is flagged for the maintainer:
  a format v2 can carry it later.
- Users who upgrade start at a streak of 0, because no daily was done before 0.6.0.
- The clock lives for the session; closing the app drops a running clock.
