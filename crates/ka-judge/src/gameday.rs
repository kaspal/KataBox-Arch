//! N7: running a game-day drill (ADR 0023). Deterministic: the same drill, seed and actions
//! give the same run, so a finished drill replays exactly from its actions.

use ka_core::gameday::{
    AlertFired, DrillAction, DrillDef, DrillScore, DrillSecond, MitigationEffect, alerts,
    drill_test, onset_s, score,
};
use ka_core::problem::ProblemDef;
use ka_core::{ComponentKind, Design, Registry};
use ka_sim::SimError;
use serde::{Deserialize, Serialize};

/// What content stores for a drill: its definition, the outage's traffic as a problem, the
/// design it starts from and the budget the cost is scored against.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DrillDoc {
    pub def: DrillDef,
    pub problem: ProblemDef,
    pub design: Design,
    pub budget: f64,
}

/// One play of a drill: every second's numbers, the alerts, and the score (the UI shows the
/// numbers as the clock reaches them, and the score at the end).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DrillRun {
    pub seed: u32,
    pub duration_s: f64,
    pub series: Vec<DrillSecond>,
    pub alerts: Vec<AlertFired>,
    pub score: DrillScore,
}

/// The share of traffic turned away at second `t` by the shed actions taken so far.
pub fn shed_share(def: &DrillDef, actions: &[DrillAction], t: u32) -> f64 {
    let now = f64::from(t);
    let kept: f64 = actions
        .iter()
        .filter(|a| a.at_s <= now)
        .filter_map(|a| {
            def.mitigations
                .iter()
                .find(|m| m.id == a.mitigation)
                .map(|m| (a, m))
        })
        .filter_map(|(a, m)| match m.effect {
            MitigationEffect::Shed { share, for_s } if for_s.is_none_or(|f| now < a.at_s + f) => {
                Some(1.0 - share.clamp(0.0, 1.0))
            }
            _ => None,
        })
        .product();
    1.0 - kept
}

/// Run the drill with the player's actions.
pub fn run_drill(
    doc: &DrillDoc,
    seed: u32,
    actions: &[DrillAction],
    registry: &Registry,
) -> Result<DrillRun, SimError> {
    let def = &doc.def;
    let base = doc
        .problem
        .tests
        .iter()
        .find(|t| t.id == "normal")
        .or_else(|| doc.problem.tests.first())
        .cloned()
        .ok_or_else(|| SimError::BadScenario("the drill's outage has no tests".into()))?;
    let mut actions: Vec<DrillAction> = actions
        .iter()
        .filter(|a| a.at_s >= 0.0 && a.at_s < def.duration_s)
        .cloned()
        .collect();
    actions.sort_by(|a, b| a.at_s.total_cmp(&b.at_s));
    let test = drill_test(&base, def, u64::from(seed), &actions);
    let r = ka_sim::simulate(
        &doc.design,
        registry,
        &doc.problem.scenario(&test),
        ka_core::rng::fnv64(format!("gameday/{}/{seed}", def.id).as_bytes()),
        &crate::options(&doc.problem),
    )?;
    let kinds: Vec<ComponentKind> = {
        let mut k: Vec<ComponentKind> = r.nodes.iter().map(|n| n.kind).collect();
        k.sort_by_key(|k| format!("{k:?}"));
        k.dedup();
        k
    };
    let series: Vec<DrillSecond> = r
        .series
        .iter()
        .map(|s| {
            let i = s.t as usize;
            DrillSecond {
                t: s.t,
                requests: s.requests,
                errors: s.errors,
                p95_ms: s.p95_ms,
                busy: kinds
                    .iter()
                    .map(|k| {
                        let b = r
                            .nodes
                            .iter()
                            .filter(|n| n.kind == *k)
                            .filter_map(|n| n.util_series.get(i).copied())
                            .fold(0.0, f64::max);
                        (*k, (b * 1000.0).round() / 1000.0)
                    })
                    .collect(),
                down: kinds
                    .iter()
                    .filter(|k| {
                        r.nodes
                            .iter()
                            .any(|n| n.kind == **k && n.down_seconds.contains(&s.t))
                    })
                    .copied()
                    .collect(),
            }
        })
        .collect();
    let onset = onset_s(def, u64::from(seed));
    let fired = alerts(&def.alerts, &series);
    let sc = score(
        def,
        onset,
        &series,
        &actions,
        |t| shed_share(def, &actions, t),
        r.cost_month,
        doc.budget,
    );
    Ok(DrillRun {
        seed,
        duration_s: def.duration_s,
        series,
        alerts: fired,
        score: sc,
    })
}
