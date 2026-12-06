//! The output contract (plan §2.4, ADR 0035): one JSON shape per feature, parsed strictly and
//! validated in Rust against the design and content.db before anything reaches the UI. Node ids
//! must exist, link targets must exist, enums are closed, and every length and count is capped.
//! A failure gets one repair turn (see `run`), then `InvalidOutput`.

use crate::provider::Feature;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

/// Output caps, one table.
pub mod caps {
    use crate::provider::Feature;

    /// `max_tokens` per feature.
    pub fn max_tokens(f: Feature) -> u32 {
        match f {
            Feature::Review => 2500,
            Feature::Followup => 800,
            Feature::Explain => 3000,
            Feature::InterviewTurn => 600,
            Feature::Debrief => 2000,
        }
    }

    pub const SUMMARY: usize = 600;
    pub const TEXT: usize = 400;
    pub const LONG_TEXT: usize = 900;
    pub const ISSUES: usize = 8;
    pub const STRENGTHS: usize = 6;
    pub const TRADEOFFS: usize = 5;
    pub const NODES: usize = 6;
    pub const WALKTHROUGHS: usize = 6;
    pub const STEPS: usize = 12;
    pub const LOOK_AT: usize = 3;
    pub const PRACTISE: usize = 6;
    pub const PHASE_NOTES: usize = 5;
    pub const FOLLOWUPS: usize = 3;
    /// Turns in a follow-up thread (questions and answers together).
    pub const THREAD_TURNS: usize = 6;
    /// AI questions in an interview.
    pub const INTERVIEW_TURNS: usize = 40;
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    High,
    Medium,
    Low,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
// The TypeScript name: ka-core and ka-judge already export a `Category`.
#[cfg_attr(feature = "specta", specta(rename = "AiCategory"))]
#[serde(rename_all = "snake_case")]
pub enum Category {
    Scalability,
    Reliability,
    Cost,
    Simplicity,
    Security,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
// The TypeScript name: ka-core and ka-judge already export a `Score`.
#[cfg_attr(feature = "specta", specta(rename = "AiScore"))]
#[serde(deny_unknown_fields)]
pub struct Score {
    pub score: u8,
    pub why: String,
}

/// The four-area rubric. Always shown apart from the judge score, labelled "AI opinion".
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Rubric {
    pub scalability: Score,
    pub reliability: Score,
    pub cost: Score,
    pub simplicity: Score,
}

/// A Component Guide entry, optionally one of its pitfalls (by index: pitfalls have no ids).
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct GuideRef {
    pub kind: String,
    #[serde(default)]
    pub pitfall: Option<u16>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Issue {
    pub title: String,
    pub detail: String,
    pub severity: Severity,
    pub category: Category,
    #[serde(default)]
    pub nodes: Vec<String>,
    #[serde(default)]
    pub guide: Option<GuideRef>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ReviewOut {
    pub summary: String,
    #[serde(default)]
    pub strengths: Vec<String>,
    #[serde(default)]
    pub issues: Vec<Issue>,
    pub rubric: Rubric,
    #[serde(default)]
    pub tradeoffs: Vec<String>,
    pub followups: Vec<String>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct FollowupOut {
    pub answer: String,
    #[serde(default)]
    pub nodes: Vec<String>,
    #[serde(default)]
    pub guide: Option<GuideRef>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Step {
    pub text: String,
    #[serde(default)]
    pub nodes: Vec<String>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Walkthrough {
    pub request_type: String,
    pub steps: Vec<Step>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Peak {
    pub text: String,
    /// True when there was no run and this is the model's estimate.
    pub estimated: bool,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LookAt {
    pub text: String,
    #[serde(default)]
    pub nodes: Vec<String>,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ExplainOut {
    pub overview: String,
    pub walkthroughs: Vec<Walkthrough>,
    pub peak: Peak,
    #[serde(default)]
    pub look_at: Vec<LookAt>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Requirements,
    Estimates,
    Design,
    DeepDive,
    WrapUp,
}

impl Phase {
    pub const ALL: [Phase; 5] = [
        Phase::Requirements,
        Phase::Estimates,
        Phase::Design,
        Phase::DeepDive,
        Phase::WrapUp,
    ];

    /// Minutes per phase: 5, 5, 20, 10, 5 (45 in all).
    pub fn minutes(self) -> u32 {
        match self {
            Phase::Requirements | Phase::Estimates | Phase::WrapUp => 5,
            Phase::Design => 20,
            Phase::DeepDive => 10,
        }
    }

    pub fn id(self) -> &'static str {
        match self {
            Phase::Requirements => "requirements",
            Phase::Estimates => "estimates",
            Phase::Design => "design",
            Phase::DeepDive => "deep_dive",
            Phase::WrapUp => "wrap_up",
        }
    }

    pub fn parse(s: &str) -> Option<Phase> {
        Phase::ALL.into_iter().find(|p| p.id() == s)
    }
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct InterviewTurnOut {
    pub say: String,
    pub phase: Phase,
    #[serde(default)]
    pub highlight: Vec<String>,
    #[serde(default)]
    pub done: bool,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PhaseNote {
    pub phase: Phase,
    pub note: String,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "type", rename_all = "snake_case", deny_unknown_fields)]
pub enum LinkTarget {
    Guide { kind: String },
    Lesson { id: String },
    Problem { id: String },
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PractiseLink {
    pub text: String,
    pub target: LinkTarget,
}

#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct DebriefOut {
    pub phases: Vec<PhaseNote>,
    pub rubric: Rubric,
    #[serde(default)]
    pub strengths: Vec<String>,
    #[serde(default)]
    pub practise: Vec<PractiseLink>,
}

/// A validated answer for any feature.
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "feature", content = "output", rename_all = "snake_case")]
pub enum AiOutput {
    Review(ReviewOut),
    Followup(FollowupOut),
    Explain(ExplainOut),
    InterviewTurn(InterviewTurnOut),
    Debrief(DebriefOut),
}

impl AiOutput {
    pub fn feature(&self) -> Feature {
        match self {
            AiOutput::Review(_) => Feature::Review,
            AiOutput::Followup(_) => Feature::Followup,
            AiOutput::Explain(_) => Feature::Explain,
            AiOutput::InterviewTurn(_) => Feature::InterviewTurn,
            AiOutput::Debrief(_) => Feature::Debrief,
        }
    }
}

/// What validation checks references against.
#[derive(Clone, Default, Debug)]
pub struct Ctx {
    /// Node ids in the design.
    pub nodes: HashSet<String>,
    /// Guide kinds and how many pitfalls each has.
    pub guide: HashMap<String, u16>,
    pub lessons: HashSet<String>,
    pub problems: HashSet<String>,
}

/// The schema text each prompt embeds as `{{schema}}`.
pub fn schema_text(f: Feature) -> &'static str {
    match f {
        Feature::Review => {
            r#"{
  "summary": string (at most 600 characters),
  "strengths": [string] (at most 6),
  "issues": [{
    "title": string, "detail": string,
    "severity": "high" | "medium" | "low",
    "category": "scalability" | "reliability" | "cost" | "simplicity" | "security",
    "nodes": [node id from the design] (at most 6),
    "guide": { "kind": component kind id, "pitfall": index into that kind's pitfalls or null } or null
  }] (at most 8),
  "rubric": { "scalability": {"score": 1-5, "why": string}, "reliability": {...}, "cost": {...}, "simplicity": {...} },
  "tradeoffs": [string] (at most 5),
  "followups": [string, string, string] (exactly 3 interviewer questions)
}"#
        }
        Feature::Followup => {
            r#"{
  "answer": string (at most 900 characters),
  "nodes": [node id from the design] (at most 6),
  "guide": { "kind": component kind id, "pitfall": index or null } or null
}"#
        }
        Feature::Explain => {
            r#"{
  "overview": string (at most 600 characters),
  "walkthroughs": [{
    "request_type": the request type's id or name,
    "steps": [{ "text": string, "nodes": [node id from the design] }] (at most 12)
  }] (at most 6, one per request type),
  "peak": { "text": string, "estimated": true when there was no run },
  "look_at": [{ "text": string, "nodes": [node id] }] (at most 3)
}"#
        }
        Feature::InterviewTurn => {
            r#"{
  "say": string (one question or reply, at most 900 characters),
  "phase": "requirements" | "estimates" | "design" | "deep_dive" | "wrap_up",
  "highlight": [node id from the design] (at most 6),
  "done": true only when the interview is over
}"#
        }
        Feature::Debrief => {
            r#"{
  "phases": [{ "phase": "requirements" | "estimates" | "design" | "deep_dive" | "wrap_up", "note": string }] (at most 5),
  "rubric": { "scalability": {"score": 1-5, "why": string}, "reliability": {...}, "cost": {...}, "simplicity": {...} },
  "strengths": [string] (at most 6),
  "practise": [{ "text": string, "target": {"type": "guide", "kind": id} | {"type": "lesson", "id": id} | {"type": "problem", "id": id} }] (at most 6)
}"#
        }
    }
}

/// The JSON object inside a model's text: strips a ``` fence and any prose around the object.
pub fn extract_json(text: &str) -> &str {
    let t = text.trim();
    match (t.find('{'), t.rfind('}')) {
        (Some(a), Some(b)) if b > a => &t[a..=b],
        _ => t,
    }
}

/// Parses and validates a model's text for a feature. `Err` holds the validator's messages (field
/// paths and our own words) for the repair turn.
pub fn parse(f: Feature, text: &str, ctx: &Ctx) -> Result<AiOutput, Vec<String>> {
    let json = extract_json(text);
    let out = match f {
        Feature::Review => serde_json::from_str(json).map(AiOutput::Review),
        Feature::Followup => serde_json::from_str(json).map(AiOutput::Followup),
        Feature::Explain => serde_json::from_str(json).map(AiOutput::Explain),
        Feature::InterviewTurn => serde_json::from_str(json).map(AiOutput::InterviewTurn),
        Feature::Debrief => serde_json::from_str(json).map(AiOutput::Debrief),
    }
    .map_err(|e| {
        vec![format!(
            "not valid JSON for this schema: {}",
            crate::error::snippet(&e.to_string())
        )]
    })?;
    let errs = validate(&out, ctx);
    if errs.is_empty() { Ok(out) } else { Err(errs) }
}

struct V<'a> {
    ctx: &'a Ctx,
    errs: Vec<String>,
}

impl V<'_> {
    fn text(&mut self, path: &str, s: &str, max: usize) {
        if s.trim().is_empty() {
            self.errs.push(format!("{path} is empty"));
        } else if s.chars().count() > max {
            self.errs
                .push(format!("{path} is longer than {max} characters"));
        }
    }
    fn list<T>(&mut self, path: &str, v: &[T], max: usize) {
        if v.len() > max {
            self.errs
                .push(format!("{path} has {} items; at most {max}", v.len()));
        }
    }
    fn texts(&mut self, path: &str, v: &[String], max_items: usize, max_len: usize) {
        self.list(path, v, max_items);
        for (i, s) in v.iter().enumerate() {
            self.text(&format!("{path}[{i}]"), s, max_len);
        }
    }
    fn nodes(&mut self, path: &str, v: &[String]) {
        self.list(path, v, caps::NODES);
        for id in v {
            if !self.ctx.nodes.contains(id) {
                self.errs.push(format!(
                    "{path}: \"{}\" is not a node id in the design",
                    crate::error::snippet(id)
                ));
            }
        }
    }
    fn guide(&mut self, path: &str, g: &Option<GuideRef>) {
        let Some(g) = g else { return };
        match self.ctx.guide.get(&g.kind) {
            None => self.errs.push(format!(
                "{path}.kind: \"{}\" is not a Component Guide kind",
                crate::error::snippet(&g.kind)
            )),
            Some(&n) => {
                if let Some(p) = g.pitfall
                    && p >= n
                {
                    self.errs.push(format!(
                        "{path}.pitfall: {p} is out of range (that kind has {n} pitfalls)"
                    ));
                }
            }
        }
    }
    fn rubric(&mut self, path: &str, r: &Rubric) {
        for (name, s) in [
            ("scalability", &r.scalability),
            ("reliability", &r.reliability),
            ("cost", &r.cost),
            ("simplicity", &r.simplicity),
        ] {
            if !(1..=5).contains(&s.score) {
                self.errs
                    .push(format!("{path}.{name}.score must be 1 to 5"));
            }
            self.text(&format!("{path}.{name}.why"), &s.why, caps::TEXT);
        }
    }
    fn target(&mut self, path: &str, t: &LinkTarget) {
        let ok = match t {
            LinkTarget::Guide { kind } => self.ctx.guide.contains_key(kind),
            LinkTarget::Lesson { id } => self.ctx.lessons.contains(id),
            LinkTarget::Problem { id } => self.ctx.problems.contains(id),
        };
        if !ok {
            self.errs
                .push(format!("{path}: that link target does not exist"));
        }
    }
}

/// Every check, as messages. Empty means valid.
pub fn validate(out: &AiOutput, ctx: &Ctx) -> Vec<String> {
    let mut v = V {
        ctx,
        errs: Vec::new(),
    };
    match out {
        AiOutput::Review(r) => {
            v.text("summary", &r.summary, caps::SUMMARY);
            v.texts("strengths", &r.strengths, caps::STRENGTHS, caps::TEXT);
            v.list("issues", &r.issues, caps::ISSUES);
            for (i, is) in r.issues.iter().enumerate() {
                let p = format!("issues[{i}]");
                v.text(&format!("{p}.title"), &is.title, caps::TEXT);
                v.text(&format!("{p}.detail"), &is.detail, caps::LONG_TEXT);
                v.nodes(&format!("{p}.nodes"), &is.nodes);
                v.guide(&format!("{p}.guide"), &is.guide);
            }
            v.rubric("rubric", &r.rubric);
            v.texts("tradeoffs", &r.tradeoffs, caps::TRADEOFFS, caps::TEXT);
            if r.followups.len() != caps::FOLLOWUPS {
                v.errs.push(format!(
                    "followups must have exactly 3 questions, not {}",
                    r.followups.len()
                ));
            }
            v.texts("followups", &r.followups, caps::FOLLOWUPS, caps::TEXT);
        }
        AiOutput::Followup(f) => {
            v.text("answer", &f.answer, caps::LONG_TEXT);
            v.nodes("nodes", &f.nodes);
            v.guide("guide", &f.guide);
        }
        AiOutput::Explain(e) => {
            v.text("overview", &e.overview, caps::SUMMARY);
            if e.walkthroughs.is_empty() {
                v.errs.push("walkthroughs is empty".into());
            }
            v.list("walkthroughs", &e.walkthroughs, caps::WALKTHROUGHS);
            for (i, w) in e.walkthroughs.iter().enumerate() {
                let p = format!("walkthroughs[{i}]");
                v.text(&format!("{p}.request_type"), &w.request_type, 80);
                if w.steps.is_empty() {
                    v.errs.push(format!("{p}.steps is empty"));
                }
                v.list(&format!("{p}.steps"), &w.steps, caps::STEPS);
                for (j, s) in w.steps.iter().enumerate() {
                    v.text(&format!("{p}.steps[{j}].text"), &s.text, caps::TEXT);
                    v.nodes(&format!("{p}.steps[{j}].nodes"), &s.nodes);
                }
            }
            v.text("peak.text", &e.peak.text, caps::LONG_TEXT);
            v.list("look_at", &e.look_at, caps::LOOK_AT);
            for (i, l) in e.look_at.iter().enumerate() {
                v.text(&format!("look_at[{i}].text"), &l.text, caps::TEXT);
                v.nodes(&format!("look_at[{i}].nodes"), &l.nodes);
            }
        }
        AiOutput::InterviewTurn(t) => {
            v.text("say", &t.say, caps::LONG_TEXT);
            v.nodes("highlight", &t.highlight);
        }
        AiOutput::Debrief(d) => {
            v.list("phases", &d.phases, caps::PHASE_NOTES);
            for (i, n) in d.phases.iter().enumerate() {
                v.text(&format!("phases[{i}].note"), &n.note, caps::LONG_TEXT);
            }
            v.rubric("rubric", &d.rubric);
            v.texts("strengths", &d.strengths, caps::STRENGTHS, caps::TEXT);
            v.list("practise", &d.practise, caps::PRACTISE);
            for (i, l) in d.practise.iter().enumerate() {
                v.text(&format!("practise[{i}].text"), &l.text, caps::TEXT);
                v.target(&format!("practise[{i}].target"), &l.target);
            }
        }
    }
    v.errs
}

#[cfg(test)]
mod tests {
    use super::*;

    pub(crate) fn ctx() -> Ctx {
        Ctx {
            nodes: ["lb", "app", "db", "cache"]
                .into_iter()
                .map(String::from)
                .collect(),
            guide: [("cache".to_string(), 3u16), ("sql".to_string(), 2)]
                .into_iter()
                .collect(),
            lessons: ["hello-traffic".to_string()].into_iter().collect(),
            problems: ["url-shortener".to_string()].into_iter().collect(),
        }
    }

    fn rubric() -> serde_json::Value {
        serde_json::json!({
            "scalability": {"score": 3, "why": "One app server."},
            "reliability": {"score": 2, "why": "Single primary."},
            "cost": {"score": 4, "why": "Cheap."},
            "simplicity": {"score": 5, "why": "Few parts."}
        })
    }

    fn review() -> serde_json::Value {
        serde_json::json!({
            "summary": "A small design that holds normal traffic.",
            "strengths": ["Cache in front of the database."],
            "issues": [{
                "title": "Single database", "detail": "If it dies, everything stops.",
                "severity": "high", "category": "reliability", "nodes": ["db"],
                "guide": {"kind": "sql", "pitfall": 1}
            }],
            "rubric": rubric(),
            "tradeoffs": ["Replicas cost more."],
            "followups": ["What if the DB dies?", "How do you shard?", "Why this cache TTL?"]
        })
    }

    #[test]
    fn a_good_review_parses() {
        let text = format!("Here you go:\n```json\n{}\n```", review());
        let out = parse(Feature::Review, &text, &ctx()).unwrap();
        assert!(matches!(out, AiOutput::Review(ref r) if r.issues.len() == 1));
    }

    #[test]
    fn every_bad_reference_and_cap_is_named() {
        let mut r = review();
        r["issues"][0]["nodes"] = serde_json::json!(["ghost"]);
        r["issues"][0]["guide"] = serde_json::json!({"kind": "sql", "pitfall": 2});
        r["rubric"]["cost"]["score"] = serde_json::json!(6);
        r["followups"] = serde_json::json!(["one", "two"]);
        r["summary"] = serde_json::json!("x".repeat(601));
        let errs = parse(Feature::Review, &r.to_string(), &ctx()).unwrap_err();
        let all = errs.join("\n");
        for want in [
            "\"ghost\" is not a node id",
            "pitfall: 2 is out of range",
            "cost.score must be 1 to 5",
            "exactly 3 questions",
            "summary is longer",
        ] {
            assert!(all.contains(want), "missing {want:?} in {all}");
        }
    }

    #[test]
    fn unknown_guide_kind_and_score_zero() {
        let mut r = review();
        r["issues"][0]["guide"] = serde_json::json!({"kind": "teleporter"});
        r["rubric"]["simplicity"]["score"] = serde_json::json!(0);
        let all = parse(Feature::Review, &r.to_string(), &ctx())
            .unwrap_err()
            .join("\n");
        assert!(all.contains("not a Component Guide kind"));
        assert!(all.contains("simplicity.score must be 1 to 5"));
    }

    #[test]
    fn closed_enums_and_unknown_fields_are_refused() {
        let mut r = review();
        r["issues"][0]["severity"] = serde_json::json!("critical");
        assert!(parse(Feature::Review, &r.to_string(), &ctx()).is_err());
        let mut r = review();
        r["issues"][0]["category"] = serde_json::json!("vibes");
        assert!(parse(Feature::Review, &r.to_string(), &ctx()).is_err());
        let mut r = review();
        r["run_this"] = serde_json::json!("rm -rf");
        assert!(parse(Feature::Review, &r.to_string(), &ctx()).is_err());
    }

    #[test]
    fn too_many_items_are_refused() {
        let mut r = review();
        let issue = r["issues"][0].clone();
        r["issues"] = serde_json::Value::Array(vec![issue; 9]);
        r["followups"] = serde_json::json!(["a", "b", "c", "d"]);
        let all = parse(Feature::Review, &r.to_string(), &ctx())
            .unwrap_err()
            .join("\n");
        assert!(all.contains("issues has 9 items; at most 8"));
        assert!(all.contains("exactly 3 questions, not 4"));
    }

    #[test]
    fn not_json_is_one_message() {
        let errs = parse(Feature::Review, "I think the design is fine!", &ctx()).unwrap_err();
        assert_eq!(errs.len(), 1);
        assert!(errs[0].starts_with("not valid JSON"));
    }

    #[test]
    fn explain_turn_and_debrief_validate() {
        let e = serde_json::json!({
            "overview": "Reads go through the cache.",
            "walkthroughs": [{"request_type": "read", "steps": [{"text": "LB picks an app", "nodes": ["lb", "app"]}]}],
            "peak": {"text": "The DB saturates first.", "estimated": true},
            "look_at": [{"text": "Cache TTL", "nodes": ["cache"]}]
        });
        assert!(parse(Feature::Explain, &e.to_string(), &ctx()).is_ok());
        let t = serde_json::json!({"say": "What is the read/write ratio?", "phase": "requirements", "highlight": [], "done": false});
        assert!(parse(Feature::InterviewTurn, &t.to_string(), &ctx()).is_ok());
        let bad = serde_json::json!({"say": "x", "phase": "lunch"});
        assert!(parse(Feature::InterviewTurn, &bad.to_string(), &ctx()).is_err());
        let d = serde_json::json!({
            "phases": [{"phase": "design", "note": "Good split."}],
            "rubric": rubric(),
            "strengths": ["Clear estimates"],
            "practise": [{"text": "Caching", "target": {"type": "guide", "kind": "cache"}},
                         {"text": "Hello", "target": {"type": "lesson", "id": "hello-traffic"}},
                         {"text": "Again", "target": {"type": "problem", "id": "url-shortener"}}]
        });
        assert!(parse(Feature::Debrief, &d.to_string(), &ctx()).is_ok());
        let mut d2 = d.clone();
        d2["practise"][1]["target"]["id"] = serde_json::json!("no-such-lesson");
        assert!(
            parse(Feature::Debrief, &d2.to_string(), &ctx())
                .unwrap_err()
                .join("")
                .contains("link target does not exist")
        );
    }

    #[test]
    fn phases_add_up_to_45_minutes() {
        assert_eq!(Phase::ALL.iter().map(|p| p.minutes()).sum::<u32>(), 45);
        assert_eq!(Phase::parse("deep_dive"), Some(Phase::DeepDive));
    }
}
