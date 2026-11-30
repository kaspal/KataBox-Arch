//! N6: classroom files. A teacher writes an assignment (`.kbclass`); a student imports it,
//! solves, and writes a hand-in (`.kbhandin`) with each design and what it measured; the
//! teacher imports hand-ins and the app judges every design again, so a hand-in can't claim
//! a result its design doesn't earn. Files only: no server, no network (ADR 0022).

use serde::{Deserialize, Serialize};

use crate::Design;

/// The first line of every classroom file's JSON (`format`), and the version this app writes.
pub const ASSIGNMENT_FORMAT: &str = "katabox-arch-assignment";
pub const HANDIN_FORMAT: &str = "katabox-arch-handin";
pub const CLASSROOM_VERSION: u32 = 1;
/// The most an assignment may hold, and the largest file the app reads.
pub const MAX_ITEMS: usize = 40;
pub const MAX_CLASS_FILE_BYTES: usize = 16 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Assignment {
    pub format: String,
    pub version: u32,
    /// Chosen by the app when the teacher saves it (`<slug>-<millis>`); a hand-in names it.
    pub id: String,
    pub title: String,
    /// The teacher's note to the class (shown as written).
    #[serde(default)]
    pub note: String,
    /// Due date, `YYYY-MM-DD` (shown, not enforced: the files carry no trusted clock).
    #[serde(default)]
    pub due: Option<String>,
    /// Problems to solve: built-in or pack problem ids, or twists (`<problem>~<twist>`).
    pub problems: Vec<String>,
    /// Lessons to watch first (ids), shown as links.
    #[serde(default)]
    pub lessons: Vec<String>,
}

/// What a design measured, as the hand-in claims it and the teacher's app finds it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct RunClaim {
    /// The judge's verdict name (`accepted`, `wrong_answer`, …).
    pub verdict: String,
    pub score: i64,
    pub p95_ms: f64,
    pub error_rate: f64,
    pub cost_month: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct HandInEntry {
    pub problem_id: String,
    pub design: Design,
    pub claimed: RunClaim,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct HandIn {
    pub format: String,
    pub version: u32,
    pub assignment_id: String,
    pub assignment_title: String,
    /// The name the student typed (not checked: there are no accounts).
    pub student: String,
    /// When it was written (UTC ms, the student's clock).
    pub written_at: i64,
    /// One entry per problem the student submitted (unsolved ones may be missing).
    pub entries: Vec<HandInEntry>,
}

/// Whether a claim matches what the design measures now (the same verdict and score; numbers
/// within a rounding error).
pub fn claim_matches(claimed: &RunClaim, found: &RunClaim) -> bool {
    let close = |a: f64, b: f64| (a - b).abs() <= 1e-6 * a.abs().max(b.abs()).max(1.0);
    claimed.verdict == found.verdict
        && claimed.score == found.score
        && close(claimed.p95_ms, found.p95_ms)
        && close(claimed.error_rate, found.error_rate)
        && close(claimed.cost_month, found.cost_month)
}

/// Check an assignment's shape (the problems themselves are checked against the catalogue by
/// the app).
pub fn check_assignment(a: &Assignment) -> Result<(), String> {
    if a.format != ASSIGNMENT_FORMAT {
        return Err("not an assignment file".into());
    }
    if a.version > CLASSROOM_VERSION {
        return Err(format!("made by a newer app (version {})", a.version));
    }
    if a.title.trim().is_empty() || a.title.len() > 200 || a.note.len() > 4000 {
        return Err("the title or note is empty or too long".into());
    }
    if a.problems.is_empty() || a.problems.len() > MAX_ITEMS || a.lessons.len() > MAX_ITEMS {
        return Err(format!("an assignment holds 1–{MAX_ITEMS} problems"));
    }
    if let Some(d) = &a.due {
        let ok = d.len() == 10
            && d.bytes().enumerate().all(|(i, b)| {
                if i == 4 || i == 7 {
                    b == b'-'
                } else {
                    b.is_ascii_digit()
                }
            });
        if !ok {
            return Err("the due date isn't YYYY-MM-DD".into());
        }
    }
    let id_ok = |s: &str| {
        !s.is_empty()
            && s.len() <= 120
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-~_".contains(&b))
    };
    if !id_ok(&a.id) || !a.problems.iter().chain(&a.lessons).all(|p| id_ok(p)) {
        return Err("an id has characters an id can't have".into());
    }
    Ok(())
}

pub fn check_handin(h: &HandIn) -> Result<(), String> {
    if h.format != HANDIN_FORMAT {
        return Err("not a hand-in file".into());
    }
    if h.version > CLASSROOM_VERSION {
        return Err(format!("made by a newer app (version {})", h.version));
    }
    if h.student.trim().is_empty() || h.student.len() > 120 {
        return Err("the student's name is empty or too long".into());
    }
    if h.entries.len() > MAX_ITEMS {
        return Err("too many entries".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn assignment() -> Assignment {
        Assignment {
            format: ASSIGNMENT_FORMAT.into(),
            version: 1,
            id: "caching-week-1".into(),
            title: "Caching week".into(),
            note: String::new(),
            due: Some("2026-12-07".into()),
            problems: vec!["url-shortener".into(), "url-shortener~ten-x".into()],
            lessons: vec![],
        }
    }

    #[test]
    fn assignments_are_checked() {
        assert!(check_assignment(&assignment()).is_ok());
        let mut a = assignment();
        a.due = Some("7/12/2026".into());
        assert!(check_assignment(&a).is_err());
        let mut a = assignment();
        a.version = 2;
        assert!(check_assignment(&a).unwrap_err().contains("newer"));
        let mut a = assignment();
        a.problems = vec!["../x".into()];
        assert!(check_assignment(&a).is_err());
        let mut a = assignment();
        a.problems.clear();
        assert!(check_assignment(&a).is_err());
    }

    #[test]
    fn claims_match_only_what_was_measured() {
        let c = RunClaim {
            verdict: "accepted".into(),
            score: 900,
            p95_ms: 120.0,
            error_rate: 0.001,
            cost_month: 1800.0,
        };
        assert!(claim_matches(&c, &c.clone()));
        let mut better = c.clone();
        better.cost_month = 900.0;
        assert!(!claim_matches(&better, &c));
        let mut v = c.clone();
        v.verdict = "wrong_answer".into();
        assert!(!claim_matches(&v, &c));
    }
}
