//! N5: a problem written in the app's editor, before it becomes a problem folder. Everything
//! is chosen from presets the simulator understands (routes, tests), so an author needs no
//! TOML; `ka-pack` turns a draft into the ordinary files and checks it like any problem
//! (ADR 0021).

use serde::{Deserialize, Serialize};

use crate::Design;
use crate::problem::{Difficulty, Nfr, ProblemDef, TestDef};
use crate::scenario::{ChaosEvent, Curve, Measure, PassCriteria, RequestType, Selector};

/// How a request type moves through the design, as the editor offers it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum RoutePreset {
    /// A service reads a store, through a cache when the design has one.
    Read,
    /// A service writes a store.
    Write,
    /// A service hands the work to a queue or stream; a worker writes the store later
    /// (judged when the work is done).
    Queued,
    /// A file straight from object storage, cacheable at a CDN.
    File,
    /// A service calls a model (Model Inference).
    Model,
}

impl RoutePreset {
    pub fn route(self) -> Vec<String> {
        let r: &[&str] = match self {
            RoutePreset::Read => &["edge?", "compute", "cache?", "datastore"],
            RoutePreset::Write => &["edge?", "compute", "datastore:write"],
            RoutePreset::Queued => &["edge?", "compute", "broker", "worker", "datastore:write"],
            RoutePreset::File => &["edge?", "datastore:object"],
            RoutePreset::Model => &["edge?", "compute", "model"],
        };
        r.iter().map(|s| (*s).to_owned()).collect()
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct DraftRequestType {
    pub id: String,
    pub name: String,
    pub name_es: String,
    /// Share of the traffic, 0–1.
    pub share: f64,
    pub route: RoutePreset,
    /// Distinct keys (users, items); 0 = the simulator's default.
    #[serde(default)]
    pub key_space: u64,
    /// Zipf skew of the keys (0 = uniform).
    #[serde(default)]
    pub skew: f64,
}

/// A test, as the editor offers it (the Sandbox's presets and a few more).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DraftTestKind {
    /// Steady traffic at the peak.
    Normal,
    /// Traffic × `x` from 20 s, for `for_s` seconds.
    Spike { x: f64, for_s: f64 },
    /// The first card of `card_kind` (a kind id such as `sql`) dies at 20 s for `for_s`.
    Kill { card_kind: String, for_s: f64 },
    /// The first card of `card_kind` takes `add_ms` longer from 20 s for `for_s`.
    Slow {
        card_kind: String,
        add_ms: f64,
        for_s: f64,
    },
    /// The Region holding the main database's primary is lost at 20 s for `for_s`.
    RegionLost { for_s: f64 },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct DraftTest {
    pub id: String,
    pub name: String,
    pub name_es: String,
    pub hidden: bool,
    pub test: DraftTestKind,
    /// A looser error limit for this test (e.g. during a failover), 0–0.1; None = the problem's.
    #[serde(default)]
    pub error_rate: Option<f64>,
}

/// A problem as the editor holds it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ProblemDraft {
    pub id: String,
    pub title: String,
    pub title_es: String,
    pub teaches: String,
    pub teaches_es: String,
    pub difficulty: Difficulty,
    #[serde(default)]
    pub tags: Vec<String>,
    pub nfr: Nfr,
    /// The problem's error limit (0–0.1).
    pub error_rate: f64,
    pub request_types: Vec<DraftRequestType>,
    pub tests: Vec<DraftTest>,
    /// Markdown: the brief, three hints and the editorial, in English and Spanish.
    pub statement: String,
    pub statement_es: String,
    pub hints: [String; 3],
    pub hints_es: [String; 3],
    pub editorial: String,
    pub editorial_es: String,
    pub reference: Option<Design>,
    pub naive: Option<Design>,
    /// When the draft was last saved (UTC ms), set by the app.
    #[serde(default)]
    pub updated_at: i64,
}

impl ProblemDraft {
    /// A new, empty draft with sensible numbers and one Normal test.
    pub fn new(id: &str) -> ProblemDraft {
        ProblemDraft {
            id: id.to_owned(),
            title: String::new(),
            title_es: String::new(),
            teaches: String::new(),
            teaches_es: String::new(),
            difficulty: Difficulty::Easy,
            tags: Vec::new(),
            nfr: Nfr {
                peak_rps: 1000.0,
                read_ratio: None,
                p95_ms: 200.0,
                availability: 0.999,
                budget_usd: 1000.0,
            },
            error_rate: 0.01,
            request_types: vec![DraftRequestType {
                id: "read".into(),
                name: "Read".into(),
                name_es: "Leer".into(),
                share: 1.0,
                route: RoutePreset::Read,
                key_space: 0,
                skew: 0.0,
            }],
            tests: vec![DraftTest {
                id: "normal".into(),
                name: "Normal day".into(),
                name_es: "Un día normal".into(),
                hidden: false,
                test: DraftTestKind::Normal,
                error_rate: None,
            }],
            statement: String::new(),
            statement_es: String::new(),
            hints: Default::default(),
            hints_es: Default::default(),
            editorial: String::new(),
            editorial_es: String::new(),
            reference: None,
            naive: None,
            updated_at: 0,
        }
    }

    /// The problem definition the draft stands for (number 1, set 1: a pack renumbers nothing,
    /// its problems are listed under the pack).
    pub fn to_def(&self) -> ProblemDef {
        let request_types = self
            .request_types
            .iter()
            .map(|r| {
                let mut t: RequestType = serde_json::from_value(serde_json::json!({
                    "id": r.id,
                    "name": r.name,
                    "name_es": r.name_es,
                    "share": r.share,
                    "route": r.route.route(),
                }))
                .expect("a request type from known fields");
                if r.key_space > 0 {
                    t.key_space = r.key_space;
                }
                if r.skew > 0.0 {
                    t.key_skew = Some(crate::scenario::KeySkew { zipf: r.skew });
                }
                if r.route == RoutePreset::Queued {
                    t.measure = Measure::Completion;
                }
                if r.route == RoutePreset::File {
                    t.cacheable = true;
                }
                t
            })
            .collect();
        let tests = self.tests.iter().map(draft_test).collect();
        ProblemDef {
            id: self.id.clone(),
            number: 1,
            set: 1,
            track: Default::default(),
            difficulty: self.difficulty,
            title: self.title.clone(),
            title_es: self.title_es.clone(),
            title_pt: Default::default(),
            teaches: self.teaches.clone(),
            teaches_es: self.teaches_es.clone(),
            teaches_pt: Default::default(),
            tags: self.tags.clone(),
            requires: Vec::new(),
            nfr: self.nfr.clone(),
            request_types,
            externals: Vec::new(),
            model_limits: Vec::new(),
            tests,
            pass: PassCriteria {
                error_rate: Some(self.error_rate),
                ..Default::default()
            },
            sample_cap: None,
            challenge_ratio: None,
            connections: false,
            replication_loss: false,
            stale_after_s: 0.0,
            twists: Vec::new(),
        }
    }
}

/// What Verify found. The draft is ready to pack when `issues` is empty.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct VerifyReport {
    /// Everything that keeps the draft from being a problem, in words.
    pub issues: Vec<String>,
    /// The reference and naive designs' results on each test (empty until both exist).
    pub reference: Vec<VerifyTest>,
    pub naive: Vec<VerifyTest>,
    pub reference_cost: f64,
    /// Seeds (of `seeds_total`) on which the reference passes every test, and on which the
    /// naive design fails a hidden test.
    pub reference_seeds: u32,
    pub naive_seeds: u32,
    pub seeds_total: u32,
    /// The proven half-cost challenge ratio, when a cheaper design passes (≤ 0.8).
    pub challenge_ratio: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct VerifyTest {
    pub id: String,
    pub hidden: bool,
    pub verdict: String,
    pub p95_ms: f64,
    pub error_rate: f64,
    pub cost_month: f64,
}

/// N5: what a pack says about itself, as the editor's Export asks for it (the app fills in the
/// oldest app version that opens it).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct AuthorPack {
    pub id: String,
    pub name: String,
    pub author: String,
    pub version: String,
    pub licence: String,
}

fn kind_selector(kind: &str) -> Selector {
    serde_json::from_value(serde_json::json!({ "kind": kind })).unwrap_or_default()
}

fn draft_test(t: &DraftTest) -> TestDef {
    let mut def = TestDef {
        id: t.id.clone(),
        name: t.name.clone(),
        name_es: t.name_es.clone(),
        name_pt: Default::default(),
        hidden: t.hidden,
        duration_s: 60.0,
        traffic: Curve::default(),
        chaos: Vec::new(),
        type_multipliers: Default::default(),
        key_skew_override: None,
        cold_caches: false,
        pass: t.error_rate.map(|e| PassCriteria {
            error_rate: Some(e),
            ..Default::default()
        }),
    };
    match &t.test {
        DraftTestKind::Normal => {}
        DraftTestKind::Spike { x, for_s } => {
            def.traffic = serde_json::from_value(
                serde_json::json!({ "spike": { "at": 20, "x": x, "for": for_s } }),
            )
            .unwrap_or_default();
        }
        DraftTestKind::Kill { card_kind, for_s } => def.chaos.push(ChaosEvent::Kill {
            target: kind_selector(card_kind),
            at: 20.0,
            for_s: Some(*for_s),
        }),
        DraftTestKind::Slow {
            card_kind,
            add_ms,
            for_s,
        } => def.chaos.push(ChaosEvent::Latency {
            target: kind_selector(card_kind),
            add_ms: *add_ms,
            at: 20.0,
            for_s: Some(*for_s),
        }),
        DraftTestKind::RegionLost { for_s } => def.chaos.push(ChaosEvent::Partition {
            zone: "@primary".into(),
            at: 20.0,
            for_s: Some(*for_s),
        }),
    }
    def
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_draft_becomes_a_problem_definition() {
        let mut d = ProblemDraft::new("my-cache");
        d.request_types.push(DraftRequestType {
            id: "jobs".into(),
            name: "Resize".into(),
            name_es: "Redimensionar".into(),
            share: 0.0,
            route: RoutePreset::Queued,
            key_space: 0,
            skew: 0.0,
        });
        d.request_types[0].key_space = 10_000;
        d.request_types[0].skew = 1.1;
        d.tests.push(DraftTest {
            id: "db-dies".into(),
            name: "The database dies".into(),
            name_es: "Cae la base de datos".into(),
            hidden: true,
            test: DraftTestKind::Kill {
                card_kind: "sql".into(),
                for_s: 30.0,
            },
            error_rate: Some(0.05),
        });
        d.tests.push(DraftTest {
            id: "rush".into(),
            name: "Rush".into(),
            name_es: "Avalancha".into(),
            hidden: false,
            test: DraftTestKind::Spike {
                x: 3.0,
                for_s: 20.0,
            },
            error_rate: None,
        });
        let def = d.to_def();
        assert_eq!(
            def.request_types[0].route,
            ["edge?", "compute", "cache?", "datastore"]
        );
        assert_eq!(def.request_types[0].key_space, 10_000);
        assert_eq!(def.request_types[1].measure, Measure::Completion);
        assert_eq!(def.pass.error_rate, Some(0.01));
        assert_eq!(def.tests.len(), 3);
        assert!(def.tests[1].hidden && def.tests[1].chaos.len() == 1);
        assert_eq!(
            def.tests[1].pass.as_ref().and_then(|p| p.error_rate),
            Some(0.05)
        );
        assert_ne!(def.tests[2].traffic, Curve::default());
        // It round-trips as TOML, the way ka-pack writes it.
        let toml_text = toml::to_string(&def).unwrap();
        let back: ProblemDef = toml::from_str(&toml_text).unwrap();
        assert_eq!(back, def);
    }
}
