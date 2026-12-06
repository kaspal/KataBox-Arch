//! The eval set (A9.5): how often a review finds a design's known flaw, and how often it raises a
//! false alarm on a design that is fine. The cases live in `crates/ka-review/eval/cases.json`:
//!
//! - the 10 Flaw Finder broken designs, each with the issue a review must raise: high or medium
//!   severity, on one of the named nodes, in one of the named categories;
//! - 5 Set 1 reference designs, each with what a review must not raise as high severity.
//!
//! Scoring is pure: it reads a validated [`ReviewOut`] and never calls a provider. The `ka-review
//! eval` command runs the cases live (a maintainer step); the offline test scores the recorded
//! answers in `eval/recorded/`.

use crate::contract::{Category, Issue, ReviewOut, Severity};
use serde::{Deserialize, Serialize};
use std::fmt::Write as _;

/// `eval/cases.json`.
#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CaseFile {
    #[serde(rename = "_about")]
    pub about: String,
    pub cases: Vec<Case>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CaseKind {
    /// A design with a known flaw, which a review must raise.
    Flaw,
    /// A reference design, on which a review must not raise certain high-severity issues.
    Reference,
}

#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Case {
    pub id: String,
    pub kind: CaseKind,
    /// The `.kbarch` file, relative to the repository root.
    pub design: String,
    pub brief: BriefSpec,
    #[serde(default)]
    pub problem_id: Option<String>,
    #[serde(default)]
    pub must_raise: Vec<Expect>,
    #[serde(default)]
    pub no_high: Vec<Expect>,
}

/// The problem text sent with the design: inline, or a file relative to the repository root.
#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BriefSpec {
    pub title: String,
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub file: Option<String>,
}

/// An issue, described loosely: any of these nodes, in any of these categories.
#[derive(Clone, PartialEq, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Expect {
    pub nodes: Vec<String>,
    pub categories: Vec<Category>,
    pub why: String,
}

impl Expect {
    pub fn matches(&self, i: &Issue) -> bool {
        self.categories.contains(&i.category) && i.nodes.iter().any(|n| self.nodes.contains(n))
    }
}

/// What a review of one case scored.
#[derive(Clone, PartialEq, Debug)]
pub struct CaseResult {
    pub id: String,
    pub kind: CaseKind,
    /// One per `must_raise`: whether a high or medium issue matched it.
    pub raised: Vec<bool>,
    /// Titles of high-severity issues that match a `no_high` rule.
    pub false_alarms: Vec<String>,
    /// The review failed (provider error or invalid output): it counts as a miss.
    pub error: Option<String>,
}

impl CaseResult {
    /// A flaw case is found when every issue it must raise was raised.
    pub fn found(&self) -> bool {
        self.error.is_none() && !self.raised.is_empty() && self.raised.iter().all(|r| *r)
    }

    pub fn failed(id: &str, kind: CaseKind, error: String) -> CaseResult {
        CaseResult {
            id: id.into(),
            kind,
            raised: Vec::new(),
            false_alarms: Vec::new(),
            error: Some(error),
        }
    }
}

/// Scores one validated review against its case.
pub fn score(case: &Case, out: &ReviewOut) -> CaseResult {
    let counts = |i: &&Issue| matches!(i.severity, Severity::High | Severity::Medium);
    let raised = case
        .must_raise
        .iter()
        .map(|e| out.issues.iter().filter(counts).any(|i| e.matches(i)))
        .collect();
    let false_alarms = out
        .issues
        .iter()
        .filter(|i| i.severity == Severity::High && case.no_high.iter().any(|e| e.matches(i)))
        .map(|i| i.title.clone())
        .collect();
    CaseResult {
        id: case.id.clone(),
        kind: case.kind,
        raised,
        false_alarms,
        error: None,
    }
}

/// The totals the report leads with.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Summary {
    pub flaws: usize,
    pub found: usize,
    pub references: usize,
    /// Reference cases with at least one false alarm.
    pub references_alarmed: usize,
    /// High-severity false alarms across all reference cases.
    pub false_alarms: usize,
    pub errors: usize,
}

impl Summary {
    /// Flaws found over flaw cases (0 with no flaw cases).
    pub fn recall(&self) -> f64 {
        if self.flaws == 0 {
            0.0
        } else {
            self.found as f64 / self.flaws as f64
        }
    }
}

pub fn summarise(results: &[CaseResult]) -> Summary {
    let flaws: Vec<&CaseResult> = results
        .iter()
        .filter(|r| r.kind == CaseKind::Flaw)
        .collect();
    let refs: Vec<&CaseResult> = results
        .iter()
        .filter(|r| r.kind == CaseKind::Reference)
        .collect();
    Summary {
        flaws: flaws.len(),
        found: flaws.iter().filter(|r| r.found()).count(),
        references: refs.len(),
        references_alarmed: refs.iter().filter(|r| !r.false_alarms.is_empty()).count(),
        false_alarms: refs.iter().map(|r| r.false_alarms.len()).sum(),
        errors: results.iter().filter(|r| r.error.is_some()).count(),
    }
}

/// Who answered, for the report's heading.
#[derive(Clone, PartialEq, Debug)]
pub struct RunInfo {
    pub date: String,
    pub provider: String,
    pub model: String,
    pub input_tokens: u64,
    pub output_tokens: u64,
    /// "live" or "recorded".
    pub source: String,
}

/// The Markdown report written to `eval/results/<date>-<model>.md`.
pub fn report(info: &RunInfo, results: &[CaseResult]) -> String {
    let s = summarise(results);
    let mut out = String::new();
    let _ = writeln!(out, "# AI review eval · {} · {}\n", info.model, info.date);
    let _ = writeln!(
        out,
        "- Provider: {} · model `{}` · {} answers",
        info.provider, info.model, info.source
    );
    let _ = writeln!(
        out,
        "- Recall: **{} of {} flaws found** ({:.0}%)",
        s.found,
        s.flaws,
        s.recall() * 100.0
    );
    let _ = writeln!(
        out,
        "- False alarms: **{}** high-severity, on {} of {} reference designs",
        s.false_alarms, s.references_alarmed, s.references
    );
    let _ = writeln!(out, "- Failed reviews (counted as misses): {}", s.errors);
    let _ = writeln!(
        out,
        "- Tokens: {} in / {} out\n",
        info.input_tokens, info.output_tokens
    );
    let _ = writeln!(out, "| Case | Kind | Result |\n| --- | --- | --- |");
    for r in results {
        let result = match (&r.error, r.kind) {
            (Some(e), _) => format!("failed: {}", e.replace('|', "/")),
            (None, CaseKind::Flaw) if r.found() => "found".into(),
            (None, CaseKind::Flaw) => "missed".into(),
            (None, CaseKind::Reference) if r.false_alarms.is_empty() => "no false alarm".into(),
            (None, CaseKind::Reference) => format!(
                "false alarm: {}",
                r.false_alarms.join("; ").replace('|', "/")
            ),
        };
        let kind = match r.kind {
            CaseKind::Flaw => "flaw",
            CaseKind::Reference => "reference",
        };
        let _ = writeln!(out, "| {} | {kind} | {result} |", r.id);
    }
    out
}

/// A civil date (UTC) from seconds since 1970, for the report's file name.
pub fn date_from_unix(secs: u64) -> String {
    // Howard Hinnant's days-to-civil algorithm.
    let z = (secs / 86_400) as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}")
}

/// A model id as a file-name part: letters, digits, `.` and `-` only.
pub fn file_part(model: &str) -> String {
    model
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' {
                c
            } else {
                '-'
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::{Rubric, Score};

    fn review(issues: Vec<Issue>) -> ReviewOut {
        let s = || Score {
            score: 3,
            why: "x".into(),
        };
        ReviewOut {
            summary: "s".into(),
            strengths: vec![],
            issues,
            rubric: Rubric {
                scalability: s(),
                reliability: s(),
                cost: s(),
                simplicity: s(),
            },
            tradeoffs: vec![],
            followups: vec!["a".into(), "b".into(), "c".into()],
        }
    }

    fn issue(sev: Severity, cat: Category, nodes: &[&str]) -> Issue {
        Issue {
            title: format!("{sev:?} {cat:?}"),
            detail: "d".into(),
            severity: sev,
            category: cat,
            nodes: nodes.iter().map(|n| n.to_string()).collect(),
            guide: None,
        }
    }

    fn case(kind: CaseKind, must: Vec<Expect>, no_high: Vec<Expect>) -> Case {
        Case {
            id: "c".into(),
            kind,
            design: "d.kbarch".into(),
            brief: BriefSpec {
                title: "t".into(),
                text: Some("x".into()),
                file: None,
            },
            problem_id: None,
            must_raise: must,
            no_high,
        }
    }

    fn expect(nodes: &[&str], cats: &[Category]) -> Expect {
        Expect {
            nodes: nodes.iter().map(|n| n.to_string()).collect(),
            categories: cats.to_vec(),
            why: "w".into(),
        }
    }

    #[test]
    fn a_flaw_needs_the_node_the_category_and_high_or_medium() {
        let c = case(
            CaseKind::Flaw,
            vec![expect(&["db"], &[Category::Reliability])],
            vec![],
        );
        let hit = |i: Issue| score(&c, &review(vec![i])).found();
        assert!(hit(issue(Severity::High, Category::Reliability, &["db"])));
        assert!(hit(issue(
            Severity::Medium,
            Category::Reliability,
            &["app", "db"]
        )));
        assert!(!hit(issue(Severity::Low, Category::Reliability, &["db"])));
        assert!(!hit(issue(Severity::High, Category::Scalability, &["db"])));
        assert!(!hit(issue(Severity::High, Category::Reliability, &["app"])));
    }

    #[test]
    fn only_high_issues_matching_a_rule_are_false_alarms() {
        let c = case(
            CaseKind::Reference,
            vec![],
            vec![expect(&["db"], &[Category::Reliability])],
        );
        let r = score(
            &c,
            &review(vec![
                issue(Severity::High, Category::Reliability, &["db"]),
                issue(Severity::Medium, Category::Reliability, &["db"]),
                issue(Severity::High, Category::Cost, &["db"]),
            ]),
        );
        assert_eq!(r.false_alarms, ["High Reliability"]);
    }

    #[test]
    fn the_summary_counts_failures_as_misses() {
        let rs = vec![
            CaseResult {
                id: "a".into(),
                kind: CaseKind::Flaw,
                raised: vec![true],
                false_alarms: vec![],
                error: None,
            },
            CaseResult::failed("b", CaseKind::Flaw, "timeout".into()),
            CaseResult {
                id: "c".into(),
                kind: CaseKind::Reference,
                raised: vec![],
                false_alarms: vec!["x".into(), "y".into()],
                error: None,
            },
        ];
        let s = summarise(&rs);
        assert_eq!((s.flaws, s.found, s.errors), (2, 1, 1));
        assert_eq!(
            (s.references, s.references_alarmed, s.false_alarms),
            (1, 1, 2)
        );
        assert!((s.recall() - 0.5).abs() < 1e-9);
        let md = report(
            &RunInfo {
                date: "2026-12-06".into(),
                provider: "anthropic".into(),
                model: "m".into(),
                input_tokens: 1,
                output_tokens: 2,
                source: "recorded".into(),
            },
            &rs,
        );
        assert!(md.contains("**1 of 2 flaws found** (50%)"), "{md}");
        assert!(md.contains("| b | flaw | failed: timeout |"));
        assert!(md.contains("false alarm: x; y"));
    }

    #[test]
    fn dates_and_file_names() {
        assert_eq!(date_from_unix(0), "1970-01-01");
        assert_eq!(date_from_unix(951_782_400), "2000-02-29");
        assert_eq!(date_from_unix(1_796_515_200), "2026-12-06");
        assert_eq!(file_part("claude-sonnet-5-5"), "claude-sonnet-5-5");
        assert_eq!(file_part("llama3.1:8b/q4"), "llama3.1-8b-q4");
    }
}
