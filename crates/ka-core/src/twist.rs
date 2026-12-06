//! N4: "what if" twists. A twist changes a problem one way: ten times the traffic, a lost
//! Region, half the budget, a new rule, a provider outage. It is judged like a problem of its
//! own, `<problem>~<twist>`, starting from the player's solved design (ADR 0020).

use serde::{Deserialize, Serialize};

use crate::problem::{ProblemDef, TestDef};
use crate::scenario::{ChaosEvent, PassCriteria};

/// The separator between a problem's id and a twist's in a twisted problem's id.
pub const TWIST_SEP: char = '~';

fn one() -> f64 {
    1.0
}

fn is_one(v: &f64) -> bool {
    *v == 1.0
}

/// One twist, as `content/problems/<id>/twists.toml` writes it (`[[twist]]`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct TwistDef {
    /// Kebab-case, unique within the problem.
    pub id: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub title_pt: String,
    /// What changed and why it matters, a short paragraph (Markdown).
    pub brief: String,
    pub brief_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub brief_pt: String,
    /// Every test's traffic is multiplied (the problem's peak rate).
    #[serde(default = "one", skip_serializing_if = "is_one")]
    pub traffic_x: f64,
    /// The budget is multiplied.
    #[serde(default = "one", skip_serializing_if = "is_one")]
    pub budget_x: f64,
    /// Chaos added to every test (a lost Region, a provider outage…).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub chaos: Vec<ChaosEvent>,
    /// A new rule: every request type's data must stay in Regions tagged so (S9), with no
    /// violation allowed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub residency: Option<String>,
    /// Tests that replace the problem's own (when the twist needs its own shapes).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tests: Vec<TestDef>,
    /// Overrides of the problem's pass criteria.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pass: Option<PassCriteria>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TwistFile {
    pub twist: Vec<TwistDef>,
}

/// A twist's reference in `content.db` (`docs` kind `twist`): the design as `.kbarch` text and
/// its monthly cost on the twist's first test.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TwistReference {
    pub design: String,
    pub ref_cost: f64,
}

/// The id of a twisted problem.
pub fn twist_problem_id(problem: &str, twist: &str) -> String {
    format!("{problem}{TWIST_SEP}{twist}")
}

/// Split `<problem>~<twist>` (None for an ordinary id).
pub fn split_twist_id(id: &str) -> Option<(&str, &str)> {
    id.split_once(TWIST_SEP)
        .filter(|(p, t)| !p.is_empty() && !t.is_empty())
}

/// The problem as the twist changes it: id `<problem>~<twist>`, titles with the twist's,
/// traffic and budget scaled, the twist's chaos added to every test (or its own tests), the
/// residency rule on every request type, and the pass overrides merged. A twist has no twists
/// and no half-cost challenge of its own.
pub fn apply_twist(def: &ProblemDef, tw: &TwistDef) -> ProblemDef {
    let mut d = def.clone();
    d.id = twist_problem_id(&def.id, &tw.id);
    d.title = format!("{} · {}", def.title, tw.title);
    d.title_es = format!("{} · {}", def.title_es, tw.title_es);
    // ADR 0026: a Portuguese title only when both halves have one (otherwise the English shows).
    d.title_pt = if def.title_pt.is_empty() || tw.title_pt.is_empty() {
        String::new()
    } else {
        format!("{} · {}", def.title_pt, tw.title_pt)
    };
    d.nfr.peak_rps *= tw.traffic_x;
    d.nfr.budget_usd *= tw.budget_x;
    if !tw.tests.is_empty() {
        d.tests = tw.tests.clone();
    }
    for t in &mut d.tests {
        t.chaos.extend(tw.chaos.iter().cloned());
    }
    if let Some(tag) = &tw.residency {
        for r in &mut d.request_types {
            r.residency = Some(tag.clone());
        }
        d.pass.residency_violations = Some(0.0);
    }
    if let Some(p) = &tw.pass {
        let merged = serde_json::to_value(&d.pass)
            .ok()
            .zip(serde_json::to_value(p).ok())
            .and_then(|(mut base, over)| {
                if let (Some(b), Some(o)) = (base.as_object_mut(), over.as_object()) {
                    for (k, v) in o {
                        if !v.is_null() {
                            b.insert(k.clone(), v.clone());
                        }
                    }
                }
                serde_json::from_value(base).ok()
            });
        if let Some(m) = merged {
            d.pass = m;
        }
    }
    d.twists.clear();
    d.challenge_ratio = None;
    d
}

#[cfg(test)]
mod tests {
    use super::*;

    const PROBLEM: &str = r#"
id = "demo"
number = 1
set = 1
difficulty = "easy"
title = "Demo"
title_es = "Demo"
teaches = "t"
teaches_es = "t"

[nfr]
peak_rps = 1000
p95_ms = 100
availability = 0.999
budget_usd = 500

[[request_types]]
id = "read"
share = 1.0
route = ["compute", "datastore"]

[[tests]]
id = "normal"
name = "Normal"
name_es = "Normal"

[[tests]]
id = "spike"
name = "Spike"
name_es = "Pico"
hidden = true

[pass]
error_rate = 0.01
"#;

    const TWISTS: &str = r#"
[[twist]]
id = "ten-x"
title = "Ten times the traffic"
title_es = "Diez veces el tráfico"
brief = "A partner launch."
brief_es = "Un lanzamiento."
traffic_x = 10
budget_x = 4

[[twist]]
id = "eu-rule"
title = "EU data stays in the EU"
title_es = "Los datos de la UE se quedan en la UE"
brief = "A new law."
brief_es = "Una ley nueva."
residency = "eu"
chaos = [{ partition = { zone = "@primary", at = 20, for = 30 } }]
pass = { error_rate = 0.02 }
"#;

    #[test]
    fn a_twist_scales_adds_and_renames() {
        let def: ProblemDef = toml::from_str(PROBLEM).unwrap();
        let file: TwistFile = toml::from_str(TWISTS).unwrap();
        let ten = apply_twist(&def, &file.twist[0]);
        assert_eq!(ten.id, "demo~ten-x");
        assert_eq!(ten.title, "Demo · Ten times the traffic");
        assert_eq!((ten.nfr.peak_rps, ten.nfr.budget_usd), (10_000.0, 2_000.0));
        assert_eq!(ten.tests.len(), 2);
        let eu = apply_twist(&def, &file.twist[1]);
        assert!(
            eu.request_types
                .iter()
                .all(|r| r.residency.as_deref() == Some("eu"))
        );
        assert_eq!(eu.pass.residency_violations, Some(0.0));
        assert_eq!(eu.pass.error_rate, Some(0.02));
        // The lost Region is added to every test, after the test's own chaos.
        assert!(eu.tests.iter().all(|t| t.chaos.len() == 1));
        assert_eq!(split_twist_id("demo~eu-rule"), Some(("demo", "eu-rule")));
        assert_eq!(split_twist_id("demo"), None);
        assert_eq!(split_twist_id("~x"), None);
    }
}
