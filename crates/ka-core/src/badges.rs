//! Badges (I6): earned locally from what the user has done, never stored on their own, never
//! sent anywhere. Each badge is a threshold over a count the app already keeps (problems solved
//! per track, cost challenges, outage replays, lessons played, estimation drills, interviews),
//! so anything that carries that progress carries the badges too.

use serde::{Deserialize, Serialize};

/// What a badge counts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum BadgeGroup {
    /// Problems solved in a track (`core`, `ai`, `de`): the badge's `track` says which.
    Track,
    Challenges,
    Replays,
    Lessons,
    Estimation,
    Interviews,
    /// N4: "what if" twists solved.
    Twists,
    /// 1.1: strict mode passed.
    Strict,
}

/// One badge: earned, or how far along.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Badge {
    /// Stable id: `<group>[-<track>]-<tier>` (`track-core-2`, `lessons-1`).
    pub id: String,
    pub group: BadgeGroup,
    pub track: Option<String>,
    /// 1 bronze, 2 silver, 3 gold.
    pub tier: u8,
    pub done: u32,
    pub needed: u32,
    pub earned: bool,
}

/// The counts badges read.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Counts {
    /// (track, solved, total) per track.
    pub tracks: Vec<(String, u32, u32)>,
    pub challenges: (u32, u32),
    /// 1.1: (problems whose strict mode was passed, problems that offer it).
    pub strict: (u32, u32),
    pub replays: (u32, u32),
    pub lessons: (u32, u32),
    pub estimation: (u32, u32),
    /// Interviews finished (problems with an interview debrief).
    pub interviews: u32,
    /// N4: (twists solved, twists in all).
    pub twists: (u32, u32),
}

/// Three tiers over a total: a first step, half, and all of it (each at least one more than
/// the last, never more than the total).
fn tiers(first: u32, total: u32) -> [u32; 3] {
    if total == 0 {
        return [0; 3];
    }
    let a = first.min(total).max(1);
    let b = total.div_ceil(2).max(a);
    [a, b, total]
}

pub fn badges(c: &Counts) -> Vec<Badge> {
    let mut out = Vec::new();
    let mut push = |group: BadgeGroup, track: Option<&str>, done: u32, needs: [u32; 3]| {
        for (i, needed) in needs.into_iter().enumerate() {
            if needed == 0 {
                continue;
            }
            let tier = i as u8 + 1;
            let name = serde_json::to_value(group)
                .ok()
                .and_then(|v| v.as_str().map(str::to_owned))
                .unwrap_or_default();
            let id = match track {
                Some(t) => format!("{name}-{t}-{tier}"),
                None => format!("{name}-{tier}"),
            };
            out.push(Badge {
                id,
                group,
                track: track.map(str::to_owned),
                tier,
                done: done.min(needed),
                needed,
                earned: done >= needed,
            });
        }
    };
    for (track, solved, total) in &c.tracks {
        push(BadgeGroup::Track, Some(track), *solved, tiers(1, *total));
    }
    push(
        BadgeGroup::Challenges,
        None,
        c.challenges.0,
        tiers(1, c.challenges.1),
    );
    push(BadgeGroup::Strict, None, c.strict.0, tiers(1, c.strict.1));
    push(
        BadgeGroup::Replays,
        None,
        c.replays.0,
        tiers(1, c.replays.1),
    );
    push(
        BadgeGroup::Lessons,
        None,
        c.lessons.0,
        tiers(1, c.lessons.1),
    );
    push(
        BadgeGroup::Estimation,
        None,
        c.estimation.0,
        tiers(10, c.estimation.1),
    );
    // Interviews have no total: one, five, twenty.
    push(BadgeGroup::Interviews, None, c.interviews, [1, 5, 20]);
    push(BadgeGroup::Twists, None, c.twists.0, tiers(1, c.twists.1));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tiers_are_a_first_step_half_and_all() {
        assert_eq!(tiers(1, 37), [1, 19, 37]);
        assert_eq!(tiers(10, 246), [10, 123, 246]);
        assert_eq!(tiers(10, 4), [4, 4, 4]);
        assert_eq!(tiers(1, 0), [0, 0, 0]);
    }

    #[test]
    fn badges_follow_the_counts() {
        let c = Counts {
            tracks: vec![("core".into(), 30, 59), ("ai".into(), 0, 10)],
            challenges: (0, 0),
            strict: (2, 120),
            replays: (20, 20),
            lessons: (1, 37),
            estimation: (9, 246),
            interviews: 5,
            twists: (3, 340),
        };
        let b = badges(&c);
        let get = |id: &str| b.iter().find(|x| x.id == id).unwrap().clone();
        assert!(
            get("track-core-1").earned && get("track-core-2").earned && !get("track-core-3").earned
        );
        assert_eq!(
            (get("track-core-3").done, get("track-core-3").needed),
            (30, 59)
        );
        assert!(!get("track-ai-1").earned);
        // No challenges in the content: no challenge badges.
        assert!(b.iter().all(|x| x.group != BadgeGroup::Challenges));
        assert!(get("replays-3").earned);
        assert!(get("strict-1").earned && !get("strict-2").earned);
        assert!(get("lessons-1").earned && !get("lessons-2").earned);
        assert!(!get("estimation-1").earned);
        assert!(get("interviews-2").earned && !get("interviews-3").earned);
        // N4: twists solved, out of all of them.
        assert!(get("twists-1").earned && !get("twists-2").earned);
        assert_eq!(get("twists-3").needed, 340);
        let ids: Vec<&str> = b.iter().map(|x| x.id.as_str()).collect();
        let mut sorted = ids.clone();
        sorted.dedup();
        assert_eq!(ids.len(), sorted.len(), "ids are unique");
    }
}
