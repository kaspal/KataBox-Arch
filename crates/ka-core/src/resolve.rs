//! F1 re-solve reminders (ADR 0027): spaced review for whole problems.
//!
//! - A problem comes back for a re-solve [`GAPS`]`[0]` days after it was first solved.
//! - An Accepted submission on or after the due day (for the problem or one of its twists)
//!   is a re-solve: the next one is due `GAPS[step]` days after it. After the last gap the
//!   problem retires.
//! - Accepted submissions before the due day don't move the schedule (an early re-solve is
//!   practice, not a review).
//!
//! Everything is derived from data `user.db` already keeps (the first solve and the Accepted
//! submissions' times), turned into the user's local days with the UI's offset: no new table,
//! nothing new to export, and the schedule is a pure function of its inputs.

use crate::review::Day;

/// Days until the next re-solve, by step: 3 days, then a week, three weeks, two months, half a
/// year. A re-solve at the last step retires the problem.
pub const GAPS: [i64; 5] = [3, 7, 21, 60, 180];

/// A solved problem's place in the re-solve schedule.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Schedule {
    /// The next re-solve: `step` re-solves done so far (0-based into [`GAPS`]), due on `due`.
    Due { step: usize, due: Day },
    /// Every gap done.
    Retired,
}

/// The schedule after a first solve on `first` and Accepted submissions on `accepted` (any
/// order; days before `first` are ignored).
pub fn schedule(first: Day, accepted: &[Day]) -> Schedule {
    let mut days: Vec<Day> = accepted.iter().copied().filter(|d| *d > first).collect();
    days.sort();
    let mut step = 0;
    let mut due = first.plus(GAPS[0]);
    for d in days {
        if d >= due {
            step += 1;
            if step >= GAPS.len() {
                return Schedule::Retired;
            }
            due = d.plus(GAPS[step]);
        }
    }
    Schedule::Due { step, due }
}

/// A UTC time in milliseconds as the user's local day, given the UI's offset in minutes
/// (JavaScript's `getTimezoneOffset`: UTC minus local, so positive west of Greenwich).
pub fn local_day(at_ms: i64, tz_offset_min: i32) -> Day {
    let local = at_ms - i64::from(tz_offset_min) * 60_000;
    Day(local.div_euclid(86_400_000))
}

/// The twist offered with a due problem on `today` (one of `twists`, the same all day), or
/// None when it has none. A fixed hash, no randomness.
pub fn twist_of_the_day<'a>(
    problem_id: &str,
    twists: &'a [String],
    today: Day,
) -> Option<&'a String> {
    if twists.is_empty() {
        return None;
    }
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in problem_id.bytes().chain(today.0.to_le_bytes()) {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    let i = usize::try_from(h % twists.len() as u64).unwrap_or(0);
    twists.get(i)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(s: &str) -> Day {
        Day::parse(s).unwrap()
    }

    #[test]
    fn a_first_solve_comes_back_after_three_days() {
        assert_eq!(
            schedule(day("2026-12-01"), &[]),
            Schedule::Due {
                step: 0,
                due: day("2026-12-04")
            }
        );
    }

    #[test]
    fn a_re_solve_on_or_after_the_due_day_moves_up_a_gap() {
        let first = day("2026-12-01");
        // On the due day: next in a week from then.
        assert_eq!(
            schedule(first, &[day("2026-12-04")]),
            Schedule::Due {
                step: 1,
                due: day("2026-12-11")
            }
        );
        // Late: the gap counts from the re-solve, not the due day.
        assert_eq!(
            schedule(first, &[day("2026-12-09")]),
            Schedule::Due {
                step: 1,
                due: day("2026-12-16")
            }
        );
    }

    #[test]
    fn an_early_re_solve_does_not_move_the_schedule() {
        let first = day("2026-12-01");
        assert_eq!(
            schedule(
                first,
                &[day("2026-12-01"), day("2026-12-02"), day("2026-12-03")]
            ),
            Schedule::Due {
                step: 0,
                due: day("2026-12-04")
            }
        );
        // Several on one due day count once.
        assert_eq!(
            schedule(first, &[day("2026-12-04"), day("2026-12-04")]),
            Schedule::Due {
                step: 1,
                due: day("2026-12-11")
            }
        );
    }

    #[test]
    fn the_last_gap_retires_the_problem() {
        let first = day("2026-01-01");
        let mut at = Vec::new();
        let mut d = first;
        for g in GAPS {
            d = d.plus(g);
            at.push(d);
        }
        assert_eq!(
            schedule(first, &at[..4]),
            Schedule::Due {
                step: 4,
                due: at[3].plus(180)
            }
        );
        assert_eq!(schedule(first, &at), Schedule::Retired);
        // Order doesn't matter.
        at.reverse();
        assert_eq!(schedule(first, &at), Schedule::Retired);
    }

    #[test]
    fn local_days_follow_the_offset() {
        // 2026-12-05 02:00 UTC is still the 4th in New York (UTC-5: offset +300) and the 5th in
        // Madrid (UTC+1: offset -60).
        let at = 1_796_436_000_000; // 2026-12-05T02:00:00Z
        assert_eq!(local_day(at, 0).iso(), "2026-12-05");
        assert_eq!(local_day(at, 300).iso(), "2026-12-04");
        assert_eq!(local_day(at, -60).iso(), "2026-12-05");
    }

    #[test]
    fn the_twist_of_the_day_is_stable_within_a_day() {
        let twists = vec!["a".to_string(), "b".to_string(), "c".to_string()];
        let today = day("2026-12-05");
        let pick = twist_of_the_day("url-shortener", &twists, today);
        assert!(pick.is_some());
        assert_eq!(pick, twist_of_the_day("url-shortener", &twists, today));
        assert_eq!(twist_of_the_day("url-shortener", &[], today), None);
        // Over a month every twist comes up.
        let seen: std::collections::BTreeSet<_> = (0..30)
            .filter_map(|i| twist_of_the_day("url-shortener", &twists, today.plus(i)))
            .collect();
        assert_eq!(seen.len(), 3);
    }
}
