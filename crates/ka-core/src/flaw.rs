//! Find the flaw (M5.3): `content/flaws/<id>/` holds `flaw.toml`, `hints.md` and
//! `hints.es.md` (three tiers), `broken.kbarch` (a working-looking design with one flaw) and
//! `fixed.kbarch` (the reference fix). The `[scenario]` is a problem's traffic part (NFRs,
//! request types, externals, tests, pass limits), so a drill is judged exactly like a
//! problem: as the problem `flaw--<id>`.

use serde::{Deserialize, Serialize};

use crate::problem::{Difficulty, Nfr, ProblemDef, TestDef};
use crate::registry::ComponentKind;
use crate::scenario::{External, PassCriteria, RequestType};

/// A text in the three languages of the app.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Said {
    pub en: String,
    pub es: String,
    pub pt: String,
}

/// 1.1: "Which one?" (ADR 0041). Before the repair, the reader looks for the one part the
/// design can't lose; every pick is switched off and measured.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Which {
    /// The part (or the zone) the design does not survive losing.
    pub answer: String,
    /// The story's heading.
    pub headline: Said,
    /// Said before the first pick.
    pub tip: Said,
    /// What the button of the repair says ("Add a second one").
    pub mend: Said,
    /// The picture's sentence once it is repaired.
    pub mended: Said,
    /// What can be picked, in the order of the list.
    pub parts: Vec<WhichPart>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WhichPart {
    /// Cards, or a zone. Several are one row: twins, of which the first is switched off.
    pub ids: Vec<String>,
    pub name: Said,
    /// The picture's sentence while it is off.
    pub seen: Said,
    /// Why it is not this one, or, for the answer, why it is.
    pub say: Said,
}

impl Which {
    /// The row a card or zone belongs to.
    pub fn part(&self, id: &str) -> Option<&WhichPart> {
        self.parts.iter().find(|p| p.ids.iter().any(|i| i == id))
    }
}

/// What the simulator measured for "Which one?", in the order of `Which::parts`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WhichMeasured {
    /// When a part goes away, in seconds.
    pub at_s: f64,
    /// The share of the requests that failed without each part, 0..=1.
    pub failed: Vec<f64>,
    /// With everything running: the share that failed, and the busiest part, 0..=1.
    pub calm_failed: f64,
    pub busiest: f64,
    pub cost: f64,
    /// The repaired design without the same part.
    pub mended_failed: f64,
    pub mended_cost: f64,
}

/// The problem id a drill is judged and run as.
pub fn flaw_problem_id(id: &str) -> String {
    format!("flaw--{id}")
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FlawScenario {
    pub nfr: Nfr,
    pub request_types: Vec<RequestType>,
    #[serde(default)]
    pub externals: Vec<External>,
    pub tests: Vec<TestDef>,
    pub pass: PassCriteria,
    #[serde(default)]
    pub sample_cap: Option<f64>,
    /// M10: async SQL failovers lose the lag window's writes.
    #[serde(default)]
    pub replication_loss: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FlawDef {
    pub id: String,
    /// Library order.
    pub number: u32,
    pub title: String,
    pub title_es: String,
    /// What the system is, in a few sentences.
    pub story: String,
    pub story_es: String,
    /// What goes wrong, as a user would report it (no spoilers).
    pub symptom: String,
    pub symptom_es: String,
    /// The test the broken design fails.
    pub target_test: String,
    /// Why it failed and what the fix changes (shown once solved).
    pub explanation: String,
    pub explanation_es: String,
    /// In Portuguese (1.1); absent in the drills made before: they are read in English.
    #[serde(default)]
    pub title_pt: String,
    #[serde(default)]
    pub story_pt: String,
    #[serde(default)]
    pub symptom_pt: String,
    #[serde(default)]
    pub explanation_pt: String,
    /// The kinds the flaw is about (links to the Guide).
    pub kinds: Vec<ComponentKind>,
    /// 1.1: the drill starts with "Which one?".
    #[serde(default)]
    pub which: Option<Which>,
    pub scenario: FlawScenario,
}

impl FlawDef {
    /// The drill as a problem, for the judge and live runs.
    pub fn problem(&self) -> ProblemDef {
        ProblemDef {
            id: flaw_problem_id(&self.id),
            number: self.number,
            set: 0,
            difficulty: Difficulty::Medium,
            title: self.title.clone(),
            title_es: self.title_es.clone(),
            title_pt: self.title_pt.clone(),
            teaches: String::new(),
            teaches_es: String::new(),
            teaches_pt: Default::default(),
            tags: Vec::new(),
            requires: Vec::new(),
            nfr: self.scenario.nfr.clone(),
            request_types: self.scenario.request_types.clone(),
            externals: self.scenario.externals.clone(),
            model_limits: Vec::new(),
            tests: self.scenario.tests.clone(),
            pass: self.scenario.pass.clone(),
            sample_cap: self.scenario.sample_cap,
            track: Default::default(),
            challenge_ratio: None,
            connections: false,
            replication_loss: self.scenario.replication_loss,
            stale_after_s: 0.0,
            twists: Vec::new(),
        }
    }
}

/// A drill as `content.db` stores it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FlawDoc {
    pub def: FlawDef,
    pub hints_en: Vec<String>,
    pub hints_es: Vec<String>,
    #[serde(default)]
    pub hints_pt: Vec<String>,
    /// `.kbarch` JSON.
    pub broken: String,
    pub fixed: String,
    /// The fixed design's monthly cost and p95 on the first test (the cost bar and the
    /// reference point, as for problems).
    pub ref_cost: f64,
    pub ref_p95_ms: f64,
    #[serde(default)]
    pub which: Option<WhichMeasured>,
}

/// One row of the Find-the-flaw list.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct FlawSummary {
    pub id: String,
    pub number: u32,
    pub title: String,
    pub title_es: String,
    pub title_pt: Option<String>,
    pub kinds: Vec<ComponentKind>,
    /// It starts with "Which one?" (`/flaws/<id>`), not in the editor.
    pub which: bool,
    pub solved: bool,
}
