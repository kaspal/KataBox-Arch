//! N3: the data of a design document: what the design must meet (a problem's requirements),
//! what it is made of and what each card costs, what it measured (every test of a problem,
//! or the Sandbox's normal traffic), and its open risks (failed tests, busy cards, single
//! points of failure). The UI writes the words (in the user's language) around these numbers,
//! and Rust saves the files (ADR 0019).

use ka_core::problem::{Nfr, ProblemDef};
use ka_core::{ComponentKind as K, Design, PropValue};
use serde::Serialize;

use crate::{App, AppError, AppErrorCode, Result};

/// A card's share of the busiest second's work above which the document calls it a hot spot.
pub const HOT_SPOT_UTIL: f64 = 0.8;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DocProblem {
    pub id: String,
    pub title: String,
    pub title_es: String,
    pub nfr: Nfr,
    pub request_types: Vec<DocRequestType>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DocRequestType {
    pub name: String,
    pub name_es: String,
    pub share: f64,
}

/// One card: what it is, what it costs a month and how busy it was on the measured run.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DocCard {
    pub id: String,
    pub label: String,
    pub kind: K,
    pub flavour: ka_core::Flavour,
    pub instances: Option<f64>,
    pub cost_month: f64,
    /// Mean utilisation (0–1) on the measured run.
    pub utilisation: f64,
}

/// One test's results. Hidden tests show their numbers only once the problem is solved.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DocTest {
    pub name: String,
    pub name_es: String,
    pub hidden: bool,
    pub verdict: String,
    pub p95_ms: Option<f64>,
    pub p99_ms: Option<f64>,
    pub error_rate: Option<f64>,
    pub cost_month: Option<f64>,
    /// The card that gave way first, when the test failed.
    pub bottleneck: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DocRisk {
    /// A test the design doesn't pass.
    FailedTest {
        test: String,
        test_es: String,
        verdict: String,
    },
    /// A card busier than `HOT_SPOT_UTIL` on the measured run.
    HotSpot { card: String, utilisation: f64 },
    /// A service with one instance, or a data store with no replica: losing it stops the
    /// requests that need it.
    SinglePoint { card: String },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DesignDoc {
    pub name: String,
    pub problem: Option<DocProblem>,
    /// Which run the card numbers come from: the problem's first test, or the Sandbox's normal
    /// traffic.
    pub measured_on: String,
    pub measured_on_es: String,
    pub cards: Vec<DocCard>,
    pub cost_month: f64,
    pub tests: Vec<DocTest>,
    pub risks: Vec<DocRisk>,
    /// N1's chart data for a problem (runs, limits, and the designs once solved).
    pub trade_off: Option<crate::problems::TradeOff>,
}

fn label(n: &ka_core::Node) -> String {
    let l = n.label.trim();
    if l.is_empty() {
        n.id.clone()
    } else {
        l.to_owned()
    }
}

fn instances(n: &ka_core::Node) -> Option<f64> {
    match n.props.get("instances") {
        Some(PropValue::Number(v)) => Some(*v),
        _ => None,
    }
}

/// Services whose loss stops requests unless they run on more than one instance.
fn is_service(k: K) -> bool {
    matches!(
        k,
        K::App
            | K::Micro
            | K::Worker
            | K::Gateway
            | K::Lb
            | K::Ws
            | K::Mqtt
            | K::Media
            | K::Streamproc
    )
}

/// Data stores whose loss stops requests unless another card replicates them.
fn is_store(k: K) -> bool {
    matches!(
        k,
        K::Sql | K::Nosql | K::Cache | K::Search | K::Graph | K::Vector | K::Tsdb | K::Coord
    )
}

/// The single points of failure: a service card with one instance (its own `instances` or its
/// kind's default), or a data store no Replicate edge joins to another card.
pub fn single_points(design: &Design, registry: &ka_core::Registry) -> Vec<String> {
    let replicated = |id: &str| {
        design
            .edges
            .iter()
            .any(|e| e.protocol == ka_core::Protocol::Replicate && (e.from == id || e.to == id))
    };
    design
        .nodes
        .iter()
        .filter(|n| {
            if is_service(n.kind) {
                let default = registry
                    .kind(n.kind)
                    .props
                    .iter()
                    .find(|p| p.key == "instances")
                    .and_then(|p| match &p.default {
                        PropValue::Number(v) => Some(*v),
                        _ => None,
                    });
                matches!(instances(n).or(default), Some(i) if i < 2.0)
            } else {
                is_store(n.kind) && !replicated(&n.id)
            }
        })
        .map(label)
        .collect()
}

impl App {
    /// N3: everything a design document says about `design`, measured for `problem_id` when
    /// given (every test), else on the Sandbox's normal traffic.
    pub async fn design_doc(&self, design: &Design, problem_id: Option<&str>) -> Result<DesignDoc> {
        let registry = &self.registry;
        let mut tests = Vec::new();
        let mut risks = Vec::new();
        let (problem, run, measured_on, measured_on_es, trade_off) = match problem_id {
            Some(id) => {
                let (def, ref_cost): (ProblemDef, f64) = self.problem_for_judging(id).await?;
                let solved = self
                    .user
                    .problem_statuses()
                    .await
                    .map_err(AppError::from)?
                    .iter()
                    .any(|s| s.problem_id == id && s.status == "solved");
                let j = crate::problems::judge_design(&def, design, registry, ref_cost);
                for (t, r) in def.tests.iter().zip(&j.tests) {
                    let verdict = serde_json::to_value(r.verdict)
                        .ok()
                        .and_then(|v| v.as_str().map(str::to_owned))
                        .unwrap_or_default();
                    let show = !t.hidden || solved;
                    if verdict != "accepted" {
                        risks.push(DocRisk::FailedTest {
                            test: t.name.clone(),
                            test_es: t.name_es.clone(),
                            verdict: verdict.clone(),
                        });
                    }
                    tests.push(DocTest {
                        name: t.name.clone(),
                        name_es: t.name_es.clone(),
                        hidden: t.hidden,
                        verdict,
                        p95_ms: show.then_some(r.p95_ms),
                        p99_ms: show.then_some(r.p99_ms),
                        error_rate: show.then_some(r.error_rate),
                        cost_month: show.then_some(r.cost_month),
                        bottleneck: r
                            .bottleneck
                            .as_ref()
                            .and_then(|b| design.nodes.iter().find(|n| n.id == b.node).map(label)),
                    });
                }
                let first = def.tests.first().ok_or_else(|| {
                    AppError::new(AppErrorCode::Internal, format!("{id}: no tests"))
                })?;
                let run = ka_judge::run_test(&def, first, design, registry)
                    .map_err(|e| AppError::new(AppErrorCode::InvalidDesign, e.to_string()))?;
                let row = self.problem_row(id).await?;
                let problem = DocProblem {
                    id: id.to_owned(),
                    title: row.title_en.clone(),
                    title_es: row.title_es.clone(),
                    nfr: def.nfr.clone(),
                    request_types: def
                        .request_types
                        .iter()
                        .filter(|t| t.share > 0.0)
                        .map(|t| DocRequestType {
                            name: t.name.clone().unwrap_or_else(|| t.id.clone()),
                            name_es: t.name_es.clone().unwrap_or_else(|| t.id.clone()),
                            share: t.share,
                        })
                        .collect(),
                };
                let trade_off = self.trade_off(id).await.ok();
                (
                    Some(problem),
                    run,
                    first.name.clone(),
                    first.name_es.clone(),
                    trade_off,
                )
            }
            None => {
                let s = crate::sandbox::sandbox_scenario(
                    design,
                    registry,
                    crate::sandbox::SandboxPreset::Normal,
                )
                .map_err(|e| AppError::new(AppErrorCode::InvalidDesign, e.to_string()))?;
                let run = ka_sim::simulate(
                    design,
                    registry,
                    &s,
                    crate::sandbox::SANDBOX_SEED,
                    &ka_sim::SimOptions::default(),
                )
                .map_err(|e| AppError::new(AppErrorCode::InvalidDesign, e.to_string()))?;
                (
                    None,
                    run,
                    "Normal traffic (Sandbox)".into(),
                    "Tráfico normal (Sandbox)".into(),
                    None,
                )
            }
        };
        let cards: Vec<DocCard> = design
            .nodes
            .iter()
            .filter(|n| n.kind != K::Client)
            .map(|n| {
                let r = run.nodes.iter().find(|x| x.id == n.id);
                DocCard {
                    id: n.id.clone(),
                    label: label(n),
                    kind: n.kind,
                    flavour: n.flavour,
                    instances: instances(n),
                    cost_month: r.map_or(0.0, |r| r.cost_month),
                    utilisation: r.map_or(0.0, |r| r.utilisation),
                }
            })
            .collect();
        for c in &cards {
            if c.utilisation >= HOT_SPOT_UTIL {
                risks.push(DocRisk::HotSpot {
                    card: c.label.clone(),
                    utilisation: c.utilisation,
                });
            }
        }
        for card in single_points(design, registry) {
            risks.push(DocRisk::SinglePoint { card });
        }
        Ok(DesignDoc {
            name: design.name.clone(),
            problem,
            measured_on,
            measured_on_es,
            cost_month: cards.iter().map(|c| c.cost_month).sum(),
            cards,
            tests,
            risks,
            trade_off,
        })
    }
}

/// One picture of a design document: a short name (`diagram`, `iso`, `chart`) and its SVG.
#[derive(Debug, Clone, PartialEq, serde::Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DocImage {
    pub name: String,
    pub svg: String,
}

/// The pictures a document may carry, and how big each may be.
const MAX_IMAGES: usize = 8;
const MAX_DOC_BYTES: usize = 32 * 1024 * 1024;

/// N3: write a Markdown design document at `path` and its pictures next to it, as
/// `<stem>-<name>.svg`. In the Markdown, `{{image:<name>}}` becomes that file's name, so the
/// links work wherever the folder is moved. Returns the Markdown file's path.
pub fn write_design_doc(
    path: &std::path::Path,
    markdown: &str,
    images: &[DocImage],
) -> Result<String> {
    let bad = |m: &str| AppError::new(AppErrorCode::InvalidInput, m.to_owned());
    if images.len() > MAX_IMAGES {
        return Err(bad("too many pictures"));
    }
    let total = markdown.len() + images.iter().map(|i| i.svg.len()).sum::<usize>();
    if total > MAX_DOC_BYTES {
        return Err(AppError::new(
            AppErrorCode::FileTooLarge,
            "design document too large",
        ));
    }
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("design")
        .to_owned();
    let dir = path.parent().unwrap_or_else(|| std::path::Path::new("."));
    let mut md = markdown.to_owned();
    for img in images {
        let ok = !img.name.is_empty()
            && img.name.len() <= 32
            && img
                .name
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        if !ok {
            return Err(bad("bad picture name"));
        }
        if !img.svg.trim_start().starts_with("<svg") {
            return Err(bad("a picture must be an SVG"));
        }
        let file = format!("{stem}-{}.svg", img.name);
        std::fs::write(dir.join(&file), img.svg.as_bytes())
            .map_err(|e| AppError::new(AppErrorCode::Io, e.to_string()))?;
        md = md.replace(&format!("{{{{image:{}}}}}", img.name), &file);
    }
    let path = path.with_extension("md");
    std::fs::write(&path, md.as_bytes())
        .map_err(|e| AppError::new(AppErrorCode::Io, e.to_string()))?;
    Ok(path.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::temp_dir;

    #[test]
    fn a_document_and_its_pictures_are_written_side_by_side() {
        let dir = temp_dir("design-doc");
        let path = dir.join("My design.md");
        let md = "# Doc\n\n![Diagram]({{image:diagram}})\n![Iso]({{image:iso}})\n";
        let images = vec![
            DocImage {
                name: "diagram".into(),
                svg: "<svg><rect/></svg>".into(),
            },
            DocImage {
                name: "iso".into(),
                svg: "<svg/>".into(),
            },
        ];
        let out = write_design_doc(&path, md, &images).unwrap();
        let text = std::fs::read_to_string(&out).unwrap();
        assert!(text.contains("![Diagram](My design-diagram.svg)"));
        assert!(text.contains("![Iso](My design-iso.svg)"));
        assert_eq!(
            std::fs::read_to_string(dir.join("My design-diagram.svg")).unwrap(),
            "<svg><rect/></svg>"
        );
        // Names that could leave the folder, and things that aren't SVG, are refused.
        for bad in [
            DocImage {
                name: "../x".into(),
                svg: "<svg/>".into(),
            },
            DocImage {
                name: "ok".into(),
                svg: "<script>".into(),
            },
        ] {
            assert!(write_design_doc(&path, md, &[bad]).is_err());
        }
    }

    #[test]
    fn single_points_are_lone_services_and_stores_without_a_replica() {
        let r = ka_core::registry();
        let node = |id: &str, kind: &str, inst: Option<f64>| ka_core::Node {
            id: id.into(),
            kind: serde_json::from_value(serde_json::json!(kind)).unwrap(),
            flavour: serde_json::from_value(serde_json::json!(match kind {
                "app" => "go",
                "sql" => "postgresql",
                "cache" => "redis",
                _ => "web",
            }))
            .unwrap(),
            label: id.to_uppercase(),
            position: ka_core::Point { x: 0.0, y: 0.0 },
            props: inst
                .map(|v| [("instances".to_string(), PropValue::Number(v))].into())
                .unwrap_or_default(),
            group_id: None,
        };
        let mut d = Design::empty("d", "d");
        d.nodes = vec![
            node("client", "client", None),
            node("one", "app", Some(1.0)),
            node("two", "app", Some(2.0)),
            node("db", "sql", None),
            node("db2", "sql", None),
            node("cache", "cache", None),
        ];
        d.edges = vec![ka_core::Edge {
            id: "r".into(),
            from: "db".into(),
            to: "db2".into(),
            protocol: ka_core::Protocol::Replicate,
        }];
        assert_eq!(
            single_points(&d, &r),
            vec!["ONE".to_string(), "CACHE".to_string()]
        );
    }
}
