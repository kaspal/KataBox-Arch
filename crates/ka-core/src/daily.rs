//! F3 daily kata (ADR 0029): one problem, one twist and one estimation drill a day, the same for
//! everyone on the same local date, picked by a fixed hash of the date (no randomness, no clock:
//! the date comes in as a [`Day`]).
//!
//! The pick is a pure function of the date and the candidate lists, so the caller passes the
//! built-in content in a stable order (sorted ids).

use crate::review::Day;

/// What the kata asks for on a day: indices into the caller's lists.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Kata {
    pub problem: usize,
    /// None when there are no twists of another problem.
    pub twist: Option<usize>,
    /// None when there are no drills.
    pub drill: Option<usize>,
}

/// FNV-1a over a salt and the day.
fn hash(salt: &[u8], day: Day) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in salt.iter().copied().chain(day.0.to_le_bytes()) {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    // A final mix, so consecutive days don't land on neighbouring indices.
    h ^= h >> 33;
    h = h.wrapping_mul(0xff51_afd7_ed55_8ccd);
    h ^ (h >> 33)
}

fn index(salt: &[u8], day: Day, len: usize) -> usize {
    usize::try_from(hash(salt, day) % len as u64).unwrap_or(0)
}

/// The kata for `day`. `twist_base[i]` is the problem a twist belongs to (an index into
/// `problems`); the twist is never one of the day's problem, so the two parts differ. Returns None
/// when there are no problems.
pub fn kata(day: Day, problems: usize, twist_base: &[usize], drills: usize) -> Option<Kata> {
    if problems == 0 {
        return None;
    }
    let problem = index(b"problem", day, problems);
    let others: Vec<usize> = (0..twist_base.len())
        .filter(|&i| twist_base[i] != problem)
        .collect();
    let twist = (!others.is_empty()).then(|| others[index(b"twist", day, others.len())]);
    let drill = (drills > 0).then(|| index(b"drill", day, drills));
    Some(Kata {
        problem,
        twist,
        drill,
    })
}

/// Consecutive days in `done` ending on `today` or the day before (a streak isn't broken until a
/// whole day passes without a daily). Any order; duplicates are fine.
pub fn streak(done: &[Day], today: Day) -> u32 {
    // A day after today (a clock set back) neither counts nor breaks the streak.
    let mut days: Vec<i64> = done.iter().map(|d| d.0).filter(|&d| d <= today.0).collect();
    days.sort_unstable_by(|a, b| b.cmp(a));
    days.dedup();
    let mut expect = match days.first() {
        Some(&d) if d == today.0 || d == today.0 - 1 => d,
        _ => return 0,
    };
    let mut n = 0;
    for d in days {
        if d != expect {
            break;
        }
        n += 1;
        expect -= 1;
    }
    n
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(s: &str) -> Day {
        Day::parse(s).unwrap()
    }

    #[test]
    fn the_kata_is_the_same_all_day_and_changes_across_days() {
        let bases: Vec<usize> = (0..340).map(|i| i / 2).collect();
        let a = kata(day("2026-12-05"), 170, &bases, 400).unwrap();
        assert_eq!(a, kata(day("2026-12-05"), 170, &bases, 400).unwrap());
        // Over a month every part takes more than a handful of values.
        let month: Vec<Kata> = (0..30)
            .map(|i| kata(day("2026-12-01").plus(i), 170, &bases, 400).unwrap())
            .collect();
        let distinct = |f: &dyn Fn(&Kata) -> usize| {
            let mut v: Vec<usize> = month.iter().map(f).collect();
            v.sort_unstable();
            v.dedup();
            v.len()
        };
        assert!(distinct(&|k| k.problem) > 20);
        assert!(distinct(&|k| k.twist.unwrap()) > 20);
        assert!(distinct(&|k| k.drill.unwrap()) > 20);
    }

    #[test]
    fn the_twist_is_never_one_of_the_days_problem() {
        let bases: Vec<usize> = (0..12).map(|i| i % 3).collect();
        for i in 0..400 {
            let k = kata(day("2026-01-01").plus(i), 3, &bases, 5).unwrap();
            assert_ne!(bases[k.twist.unwrap()], k.problem);
        }
        // Only twists of the day's problem: no twist part.
        assert_eq!(kata(day("2026-12-05"), 1, &[0, 0], 0).unwrap().twist, None);
        assert_eq!(kata(day("2026-12-05"), 1, &[0, 0], 0).unwrap().drill, None);
        assert_eq!(kata(day("2026-12-05"), 0, &[], 3), None);
    }

    #[test]
    fn a_streak_counts_consecutive_days_ending_today_or_yesterday() {
        let d = |s: &[&str]| s.iter().map(|x| day(x)).collect::<Vec<_>>();
        let today = day("2026-12-05");
        assert_eq!(streak(&[], today), 0);
        assert_eq!(streak(&d(&["2026-12-05"]), today), 1);
        assert_eq!(streak(&d(&["2026-12-03", "2026-12-04"]), today), 2);
        assert_eq!(streak(&d(&["2026-12-02", "2026-12-03"]), today), 0);
        assert_eq!(
            streak(
                &d(&[
                    "2026-12-05",
                    "2026-12-03",
                    "2026-12-04",
                    "2026-12-04",
                    "2026-11-30"
                ]),
                today
            ),
            3
        );
        // A day after today (a clock change) doesn't break it.
        assert_eq!(streak(&d(&["2026-12-06", "2026-12-05"]), today), 1);
    }
}
