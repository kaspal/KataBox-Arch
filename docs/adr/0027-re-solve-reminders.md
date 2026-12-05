# ADR 0027: Re-solve reminders (F1)

## Context
Quiz questions and number cards already come back on a spaced schedule (ADR 0010, ADR 0018), but a solved problem
never does. Re-solving a design weeks later, without the old canvas, is how the patterns stick.

## Decision
- **Schedule (`ka_core::resolve`):** a problem comes back 3 days after its first solve, then 7, 21, 60 and 180
  days after each re-solve. After the fifth re-solve it retires. A re-solve is an Accepted submission on or after the
  due day, for the problem or any of its twists. An earlier one is practice and doesn't move the schedule.
- **Derived, not stored:** the schedule is a pure function of the first-solve time and the Accepted submissions'
  times, which `user.db` already keeps (and the progress export carries). There is no new table, no migration and no
  export change. Times become local days with the UI's `getTimezoneOffset`, sent with today's date, so the result
  depends only on its inputs (no clock in the function).
- **Two ways back in:**
  - *From scratch* opens the problem on an empty canvas (`?start=fresh`). The autosaved draft then follows the new
    canvas; the earlier designs stay in the submissions.
  - *A twist from your design* opens one of the problem's twists with your best Accepted design (`?start=mine`). The
    twist is picked by a fixed hash of the problem and the day, so it is the same all day and different across days.
- **Where it shows:** Home lists up to three due problems (none: no card). Progress lists every due problem, the next
  20 coming back, and how many have retired. Only built-in problems take part (not packs, drills or replays).

## Consequences
- A user who solved problems before 0.6.0 sees them come back based on their first-solve dates. Long-solved
  problems can all be due at once on the first day; Home shows three and Progress the rest.
- Starting from scratch replaces the draft. That is a choice the user makes on the button, and the submissions keep
  the old designs.
