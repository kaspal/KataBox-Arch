//! Interview mode (I3, no AI): a timed problem in three steps. First the requirements: the
//! candidate picks the questions they would ask from a fixed list (some matter for the design,
//! some don't) and the brief answers them. Then the design and a run. Then a rubric score out of
//! 100 with a short debrief. Everything here is pure: `ka-app` judges the design and passes
//! the facts in.

use serde::{Deserialize, Serialize};

use crate::ComponentKind;

/// A question the candidate may ask. The UI names them (`interview.ask.<id>`); which ones
/// matter stays here until the debrief.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum InterviewAsk {
    PeakRps,
    ReadMix,
    LatencyTarget,
    Availability,
    Budget,
    RequestTypes,
    Externals,
    Language,
    Colours,
    TeamSize,
    CloudConsole,
}

impl InterviewAsk {
    /// The list in the order it's shown (relevant and off-topic questions interleaved).
    pub const ALL: [InterviewAsk; 11] = [
        InterviewAsk::PeakRps,
        InterviewAsk::Language,
        InterviewAsk::ReadMix,
        InterviewAsk::LatencyTarget,
        InterviewAsk::Colours,
        InterviewAsk::Availability,
        InterviewAsk::RequestTypes,
        InterviewAsk::TeamSize,
        InterviewAsk::Budget,
        InterviewAsk::Externals,
        InterviewAsk::CloudConsole,
    ];

    /// Whether the answer changes the design (the rubric counts these).
    pub fn matters(self) -> bool {
        !matches!(
            self,
            InterviewAsk::Language
                | InterviewAsk::Colours
                | InterviewAsk::TeamSize
                | InterviewAsk::CloudConsole
        )
    }
}

/// One line of a list answer (a request type, an external provider).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AnswerItem {
    pub name: String,
    pub name_es: String,
    /// A share (0–1) for request types; a median in ms for providers.
    pub value: f64,
}

/// What the brief answers. `value`/`unit` for a number, `items` for a list; neither for a
/// question that doesn't change the design ("it doesn't matter here").
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct InterviewAnswer {
    pub ask: InterviewAsk,
    pub value: Option<f64>,
    pub unit: Option<String>,
    pub items: Vec<AnswerItem>,
}

/// Points out of a maximum.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Criterion {
    pub points: u32,
    pub max: u32,
}

/// A test the design failed, by name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct FailedTest {
    pub id: String,
    pub name: String,
    pub name_es: String,
    pub hidden: bool,
}

/// The rubric and what the debrief says.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct InterviewRubric {
    pub total: u32,
    pub requirements: Criterion,
    pub slos: Criterion,
    pub cost: Criterion,
    pub pieces: Criterion,
    /// Questions that matter and weren't asked; off-topic questions that were.
    pub missed: Vec<InterviewAsk>,
    pub off_topic: Vec<InterviewAsk>,
    pub failed_tests: Vec<FailedTest>,
    pub tests_total: u32,
    pub cost_month: f64,
    pub budget: f64,
    pub missing_pieces: Vec<ComponentKind>,
}

pub const REQUIREMENTS_MAX: u32 = 25;
pub const SLOS_MAX: u32 = 35;
pub const COST_MAX: u32 = 20;
pub const PIECES_MAX: u32 = 20;
/// Points an off-topic question costs (time spent on it in a real interview).
pub const OFF_TOPIC_COST: u32 = 3;

/// The facts the rubric reads from a judged design.
pub struct Judged<'a> {
    pub failed_tests: Vec<FailedTest>,
    pub tests_total: u32,
    pub cost_month: f64,
    pub budget: f64,
    /// The problem's key pieces (from its reference) and the kinds the design uses.
    pub key_pieces: &'a [ComponentKind],
    pub design_kinds: &'a [ComponentKind],
}

fn share(part: u32, whole: u32, max: u32) -> u32 {
    if whole == 0 {
        max
    } else {
        ((part as f64 / whole as f64) * max as f64).round() as u32
    }
}

/// The rubric: requirements covered (minus off-topic questions), tests passed, cost against
/// the budget (full within it, half up to 1.5×, none beyond), key pieces present.
pub fn rubric(asked: &[InterviewAsk], j: &Judged) -> InterviewRubric {
    let relevant: Vec<InterviewAsk> = InterviewAsk::ALL
        .into_iter()
        .filter(|a| a.matters())
        .collect();
    let missed: Vec<InterviewAsk> = relevant
        .iter()
        .copied()
        .filter(|a| !asked.contains(a))
        .collect();
    let mut off_topic: Vec<InterviewAsk> = asked.iter().copied().filter(|a| !a.matters()).collect();
    off_topic.dedup();
    let covered = (relevant.len() - missed.len()) as u32;
    let req = share(covered, relevant.len() as u32, REQUIREMENTS_MAX)
        .saturating_sub(OFF_TOPIC_COST * off_topic.len() as u32);
    let passed = j.tests_total.saturating_sub(j.failed_tests.len() as u32);
    let slos = share(passed, j.tests_total, SLOS_MAX);
    let cost = if j.budget <= 0.0 || j.cost_month <= j.budget {
        COST_MAX
    } else if j.cost_month <= 1.5 * j.budget {
        COST_MAX / 2
    } else {
        0
    };
    let missing_pieces: Vec<ComponentKind> = j
        .key_pieces
        .iter()
        .copied()
        .filter(|k| !j.design_kinds.contains(k))
        .collect();
    let pieces = share(
        (j.key_pieces.len() - missing_pieces.len()) as u32,
        j.key_pieces.len() as u32,
        PIECES_MAX,
    );
    InterviewRubric {
        total: req + slos + cost + pieces,
        requirements: Criterion {
            points: req,
            max: REQUIREMENTS_MAX,
        },
        slos: Criterion {
            points: slos,
            max: SLOS_MAX,
        },
        cost: Criterion {
            points: cost,
            max: COST_MAX,
        },
        pieces: Criterion {
            points: pieces,
            max: PIECES_MAX,
        },
        missed,
        off_topic,
        failed_tests: j.failed_tests.clone(),
        tests_total: j.tests_total,
        cost_month: j.cost_month,
        budget: j.budget,
        missing_pieces,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ComponentKind as K;

    fn judged<'a>(failed: usize, cost: f64, keys: &'a [K], kinds: &'a [K]) -> Judged<'a> {
        Judged {
            failed_tests: (0..failed)
                .map(|i| FailedTest {
                    id: format!("t{i}"),
                    name: "T".into(),
                    name_es: "T".into(),
                    hidden: true,
                })
                .collect(),
            tests_total: 3,
            cost_month: cost,
            budget: 1000.0,
            key_pieces: keys,
            design_kinds: kinds,
        }
    }

    #[test]
    fn a_perfect_interview_scores_100() {
        let asked: Vec<InterviewAsk> = InterviewAsk::ALL
            .into_iter()
            .filter(|a| a.matters())
            .collect();
        let r = rubric(
            &asked,
            &judged(0, 900.0, &[K::Cache, K::Sql], &[K::App, K::Cache, K::Sql]),
        );
        assert_eq!(r.total, 100);
        assert!(r.missed.is_empty() && r.off_topic.is_empty() && r.missing_pieces.is_empty());
    }

    #[test]
    fn each_criterion_takes_its_share() {
        // Three of seven relevant questions, one off-topic: round(3/7 × 25) − 3 = 8.
        let asked = [
            InterviewAsk::PeakRps,
            InterviewAsk::LatencyTarget,
            InterviewAsk::Budget,
            InterviewAsk::Colours,
        ];
        let r = rubric(&asked, &judged(1, 1400.0, &[K::Cache, K::Sql], &[K::Sql]));
        assert_eq!(r.requirements.points, 8);
        assert_eq!(r.off_topic, [InterviewAsk::Colours]);
        assert_eq!(r.missed.len(), 4);
        // Two of three tests: round(2/3 × 35) = 23.
        assert_eq!(r.slos.points, 23);
        // 1.4× the budget: half.
        assert_eq!(r.cost.points, 10);
        // One of two key pieces.
        assert_eq!(r.pieces.points, 10);
        assert_eq!(r.missing_pieces, [K::Cache]);
        assert_eq!(r.total, 8 + 23 + 10 + 10);
        // Far over budget: nothing for cost; off-topic questions never go below zero.
        let r = rubric(&[InterviewAsk::Colours; 1], &judged(3, 5000.0, &[], &[]));
        assert_eq!(
            (
                r.requirements.points,
                r.slos.points,
                r.cost.points,
                r.pieces.points
            ),
            (0, 0, 0, 20)
        );
    }
}
