//! N7: game day. A drill runs a design with hidden failures; alerts fire from the run's own
//! per-second metrics; the player mitigates at a moment of the run. A mitigation is a change
//! to the scenario from that moment (end a failure after a delay, scale a kind of card, shed
//! a share of the traffic), so the run up to that moment is unchanged and the whole drill
//! replays exactly from its list of actions (ADR 0023).

use serde::{Deserialize, Serialize};

use crate::ComponentKind;
use crate::problem::TestDef;
use crate::scenario::{ChaosEvent, Selector};

/// What an alert watches, each second.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case", tag = "metric")]
pub enum AlertMetric {
    /// The whole design's p95 in the second, ms.
    P95Ms,
    /// Errors over requests in the second, 0–1.
    ErrorRate,
    /// The busiest card of a kind, 0–1.
    Busy { kind: ComponentKind },
    /// A card of a kind is down.
    Down { kind: ComponentKind },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
// No deny_unknown_fields: serde can't combine it with the flattened kind.
pub struct AlertRule {
    pub id: String,
    pub name: String,
    pub name_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when absent; the UI reads it as is).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_pt: Option<String>,
    #[serde(flatten)]
    pub metric: AlertMetric,
    /// Fires when the metric is above this (Down ignores it).
    #[serde(default)]
    pub above: f64,
    /// For this many seconds in a row.
    #[serde(default = "one")]
    pub for_s: u32,
}

fn one() -> u32 {
    1
}

/// What a mitigation does from the moment it's applied.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case", tag = "do")]
pub enum MitigationEffect {
    /// The drill's failure `incident` (an index into its chaos) ends `delay_s` later: a
    /// rollback, a restart, a failover, a switch to the fallback.
    End { incident: usize, delay_s: f64 },
    /// Cards of `kind` get `x` times their instances `delay_s` later (new instances boot).
    Scale {
        kind: ComponentKind,
        x: f64,
        delay_s: f64,
    },
    /// `share` of the incoming traffic is turned away at the edge (counted as failed
    /// requests in the score), for `for` seconds (to the end when absent).
    Shed {
        share: f64,
        #[serde(default, rename = "for")]
        for_s: Option<f64>,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
// No deny_unknown_fields: serde can't combine it with the flattened kind.
pub struct MitigationDef {
    pub id: String,
    pub name: String,
    pub name_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when absent; the UI reads it as is).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name_pt: Option<String>,
    #[serde(flatten)]
    pub effect: MitigationEffect,
}

/// A drill as content defines it (`content/gamedays/<id>.toml`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct DrillDef {
    pub id: String,
    pub number: u32,
    /// The outage replay it's drawn from (its design "as it was" and its traffic).
    pub outage: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub title_pt: String,
    pub brief: String,
    pub brief_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub brief_pt: String,
    /// The runbook (Markdown), shown beside the run.
    pub runbook: String,
    pub runbook_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub runbook_pt: String,
    pub duration_s: f64,
    /// The failures, with `at` measured from the onset; they last until mitigated.
    pub incidents: Vec<ChaosEvent>,
    /// The onset is drawn (from the drill id) between these seconds.
    pub onset_from_s: f64,
    pub onset_to_s: f64,
    pub alerts: Vec<AlertRule>,
    pub mitigations: Vec<MitigationDef>,
    /// The error rate under which the drill counts as mitigated (sustained 5 s).
    pub recovered_below: f64,
    /// For incidents that hurt latency more than errors: the p95 (ms) the drill must also be
    /// under to count as mitigated.
    #[serde(default)]
    pub recovered_p95_ms: Option<f64>,
    /// The mitigations that fix it (ids), applied 10 s after the onset by the content check.
    pub solution: Vec<String>,
}

/// One thing the player did: a mitigation (by id) at a second of the run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct DrillAction {
    pub at_s: f64,
    pub mitigation: String,
}

/// The second the incident starts (stable per drill and seed).
pub fn onset_s(d: &DrillDef, seed: u64) -> f64 {
    let span = (d.onset_to_s - d.onset_from_s).max(0.0).floor();
    let h = crate::rng::fnv64(format!("{}/{seed}", d.id).as_bytes());
    d.onset_from_s.floor()
        + if span > 0.0 {
            (h % (span as u64 + 1)) as f64
        } else {
            0.0
        }
}

/// The drill's test with the onset placed and the player's actions applied, in the order
/// they were taken. Unknown mitigation ids are ignored (the app checks them first).
pub fn drill_test(base: &TestDef, d: &DrillDef, seed: u64, actions: &[DrillAction]) -> TestDef {
    let onset = onset_s(d, seed);
    let mut t = base.clone();
    t.duration_s = d.duration_s;
    t.hidden = false;
    let first = t.chaos.len();
    t.chaos.extend(d.incidents.iter().map(|e| {
        let mut e = e.clone();
        *e.at_mut() += onset;
        e
    }));
    for a in actions {
        let Some(m) = d.mitigations.iter().find(|m| m.id == a.mitigation) else {
            continue;
        };
        match &m.effect {
            MitigationEffect::End { incident, delay_s } => {
                if let Some(e) = t.chaos.get_mut(first + incident) {
                    let at = e.at();
                    let Some(for_s) = e.for_mut() else { continue };
                    let end = (a.at_s + delay_s).max(at);
                    let cur = for_s.map_or(f64::INFINITY, |f| at + f);
                    if end < cur {
                        *for_s = Some(end - at);
                    }
                }
            }
            MitigationEffect::Scale { kind, x, delay_s } => t.chaos.push(ChaosEvent::Scale {
                target: Selector {
                    kind: Some(*kind),
                    all: true,
                    ..Selector::default()
                },
                x: *x,
                at: a.at_s + delay_s,
            }),
            MitigationEffect::Shed { share, for_s } => t.chaos.push(ChaosEvent::Traffic {
                x: (1.0 - share).clamp(0.0, 1.0),
                at: a.at_s,
                for_s: *for_s,
            }),
        }
    }
    t
}

/// One alert firing.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AlertFired {
    pub id: String,
    pub at_s: u32,
}

/// What a drill measured each second (what the alerts and the charts read).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DrillSecond {
    pub t: u32,
    pub requests: f64,
    pub errors: f64,
    pub p95_ms: f64,
    /// Busiest card of each kind the alerts watch, and whether one is down.
    pub busy: Vec<(ComponentKind, f64)>,
    pub down: Vec<ComponentKind>,
}

/// The seconds each alert first fires (once per continuous episode).
pub fn alerts(rules: &[AlertRule], series: &[DrillSecond]) -> Vec<AlertFired> {
    let mut out = Vec::new();
    for r in rules {
        let mut run = 0u32;
        let mut firing = false;
        for s in series {
            let hot = match &r.metric {
                AlertMetric::P95Ms => s.p95_ms > r.above,
                AlertMetric::ErrorRate => s.requests > 0.0 && s.errors / s.requests > r.above,
                AlertMetric::Busy { kind } => s.busy.iter().any(|(k, b)| k == kind && *b > r.above),
                AlertMetric::Down { kind } => s.down.contains(kind),
            };
            run = if hot { run + 1 } else { 0 };
            if run >= r.for_s.max(1) && !firing {
                firing = true;
                out.push(AlertFired {
                    id: r.id.clone(),
                    at_s: s.t,
                });
            } else if run == 0 {
                firing = false;
            }
        }
    }
    out.sort_by(|a, b| a.at_s.cmp(&b.at_s).then(a.id.cmp(&b.id)));
    out
}

/// The drill's score and its parts.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DrillScore {
    pub onset_s: f64,
    /// From the onset to the player's first action (None: never acted).
    pub notice_s: Option<f64>,
    /// From the onset to the first second of 5 in a row under `recovered_below` (None:
    /// never recovered).
    pub mitigate_s: Option<f64>,
    /// Failed and shed requests over all requests after the onset (with a p95 limit, every
    /// request of a second slower than it counts as failed).
    pub error_share: f64,
    pub cost_month: f64,
    pub points: u32,
}

/// 100 points: 25 for noticing fast (full under 10 s, none after 60 s), 35 for mitigating
/// fast (full under 20 s, none after 120 s or never), 30 for few errors (full at 0, none at
/// 30% or more), 10 for keeping the cost within `budget` (none at twice it).
pub fn score(
    d: &DrillDef,
    onset: f64,
    series: &[DrillSecond],
    actions: &[DrillAction],
    shed_share: impl Fn(u32) -> f64,
    cost_month: f64,
    budget: f64,
) -> DrillScore {
    let notice_s = actions
        .iter()
        .map(|a| a.at_s)
        .fold(None, |m: Option<f64>, t| Some(m.map_or(t, |m| m.min(t))))
        .map(|t| (t - onset).max(0.0));
    let mut streak = 0;
    let mut mitigate_s = None;
    let (mut req, mut bad) = (0.0, 0.0);
    for s in series.iter().filter(|s| f64::from(s.t) >= onset) {
        let shed = shed_share(s.t);
        let total = if shed < 1.0 {
            s.requests / (1.0 - shed)
        } else {
            s.requests
        };
        // Retried failures can count more errors than requests: a second fails at most whole.
        let failed = (s.errors + total - s.requests).min(total);
        // A drill judged on latency too: a second slower than its limit failed its users.
        let fast = d.recovered_p95_ms.is_none_or(|p| s.p95_ms <= p);
        req += total;
        bad += if fast { failed } else { total };
        let rate = if total > 0.0 { failed / total } else { 0.0 };
        if rate < d.recovered_below && fast && f64::from(s.t) > onset + 1.0 {
            streak += 1;
            if streak == 5 && mitigate_s.is_none() {
                mitigate_s = Some(f64::from(s.t) - 4.0 - onset);
            }
        } else {
            streak = 0;
            mitigate_s = None;
        }
    }
    let error_share = if req > 0.0 { bad / req } else { 0.0 };
    let lin = |v: f64, full: f64, none: f64| ((none - v) / (none - full)).clamp(0.0, 1.0);
    let p_notice = notice_s.map_or(0.0, |s| lin(s, 10.0, 60.0)) * 25.0;
    let p_mitigate = mitigate_s.map_or(0.0, |s| lin(s, 20.0, 120.0)) * 35.0;
    let p_errors = lin(error_share, 0.0, 0.3) * 30.0;
    let p_cost = if budget > 0.0 {
        lin(cost_month / budget, 1.0, 2.0)
    } else {
        1.0
    } * 10.0;
    DrillScore {
        onset_s: onset,
        notice_s,
        mitigate_s,
        error_share,
        cost_month,
        points: (p_notice + p_mitigate + p_errors + p_cost).round() as u32,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn drill() -> DrillDef {
        DrillDef {
            id: "bad-deploy".into(),
            number: 1,
            outage: "bad-deploy".into(),
            title: "T".into(),
            title_es: "T".into(),
            title_pt: Default::default(),
            brief: String::new(),
            brief_es: String::new(),
            brief_pt: Default::default(),
            runbook: String::new(),
            runbook_es: String::new(),
            runbook_pt: Default::default(),
            duration_s: 120.0,
            incidents: vec![ChaosEvent::Deploy {
                target: Selector {
                    kind: Some(ComponentKind::App),
                    ..Selector::default()
                },
                at: 0.0,
                error_rate: 0.3,
                add_ms: 0.0,
                for_s: None,
            }],
            onset_from_s: 20.0,
            onset_to_s: 40.0,
            alerts: vec![AlertRule {
                id: "errors".into(),
                name: "Errors".into(),
                name_es: "Errores".into(),
                name_pt: Default::default(),
                metric: AlertMetric::ErrorRate,
                above: 0.05,
                for_s: 2,
            }],
            mitigations: vec![
                MitigationDef {
                    id: "rollback".into(),
                    name: "Roll back".into(),
                    name_es: "Revertir".into(),
                    name_pt: Default::default(),
                    effect: MitigationEffect::End {
                        incident: 0,
                        delay_s: 5.0,
                    },
                },
                MitigationDef {
                    id: "scale".into(),
                    name: "Scale".into(),
                    name_es: "Escalar".into(),
                    name_pt: Default::default(),
                    effect: MitigationEffect::Scale {
                        kind: ComponentKind::App,
                        x: 2.0,
                        delay_s: 30.0,
                    },
                },
                MitigationDef {
                    id: "shed".into(),
                    name: "Shed".into(),
                    name_es: "Descartar".into(),
                    name_pt: Default::default(),
                    effect: MitigationEffect::Shed {
                        share: 0.25,
                        for_s: None,
                    },
                },
            ],
            recovered_below: 0.01,
            recovered_p95_ms: None,
            solution: vec!["rollback".into()],
        }
    }

    fn base() -> TestDef {
        toml::from_str("id = \"incident\"\nname = \"I\"\nname_es = \"I\"").unwrap()
    }

    #[test]
    fn the_onset_is_stable_and_in_its_window() {
        let d = drill();
        for seed in 0..50 {
            let o = onset_s(&d, seed);
            assert!((20.0..=40.0).contains(&o), "{o}");
            assert_eq!(o, onset_s(&d, seed));
        }
        assert!(
            (0..50)
                .map(|s| onset_s(&d, s) as u32)
                .collect::<std::collections::BTreeSet<_>>()
                .len()
                > 5
        );
    }

    #[test]
    fn actions_change_the_run_only_from_their_moment() {
        let d = drill();
        let onset = onset_s(&d, 1);
        let none = drill_test(&base(), &d, 1, &[]);
        assert_eq!(none.duration_s, 120.0);
        assert_eq!(none.chaos[0].at(), onset);
        let ChaosEvent::Deploy { for_s, .. } = &none.chaos[0] else {
            panic!()
        };
        assert_eq!(*for_s, None, "lasts until mitigated");
        let acted = drill_test(
            &base(),
            &d,
            1,
            &[
                DrillAction {
                    at_s: onset + 10.0,
                    mitigation: "rollback".into(),
                },
                DrillAction {
                    at_s: onset + 12.0,
                    mitigation: "scale".into(),
                },
                DrillAction {
                    at_s: onset + 12.0,
                    mitigation: "shed".into(),
                },
                DrillAction {
                    at_s: onset + 13.0,
                    mitigation: "nope".into(),
                },
            ],
        );
        let ChaosEvent::Deploy { for_s, .. } = &acted.chaos[0] else {
            panic!()
        };
        assert_eq!(*for_s, Some(15.0), "ends 5 s after the rollback");
        assert!(
            matches!(acted.chaos[1], ChaosEvent::Scale { x, at, .. } if x == 2.0 && at == onset + 42.0)
        );
        assert!(
            matches!(acted.chaos[2], ChaosEvent::Traffic { x, at, for_s: None } if x == 0.75 && at == onset + 12.0)
        );
        assert_eq!(acted.chaos.len(), 3);
        // A later rollback never lengthens a failure already ended.
        let twice = drill_test(
            &base(),
            &d,
            1,
            &[
                DrillAction {
                    at_s: onset + 10.0,
                    mitigation: "rollback".into(),
                },
                DrillAction {
                    at_s: onset + 30.0,
                    mitigation: "rollback".into(),
                },
            ],
        );
        let ChaosEvent::Deploy { for_s, .. } = &twice.chaos[0] else {
            panic!()
        };
        assert_eq!(*for_s, Some(15.0));
    }

    fn sec(t: u32, req: f64, err: f64) -> DrillSecond {
        DrillSecond {
            t,
            requests: req,
            errors: err,
            p95_ms: 50.0,
            busy: vec![],
            down: vec![],
        }
    }

    #[test]
    fn alerts_fire_once_per_episode() {
        let d = drill();
        let s: Vec<_> = (0..20)
            .map(|t| {
                sec(
                    t,
                    100.0,
                    if (5..9).contains(&t) || (12..13).contains(&t) || t >= 15 {
                        30.0
                    } else {
                        0.0
                    },
                )
            })
            .collect();
        let fired = alerts(&d.alerts, &s);
        assert_eq!(
            fired.iter().map(|a| a.at_s).collect::<Vec<_>>(),
            [6, 16],
            "needs 2 s in a row; the 1 s blip doesn't fire"
        );
    }

    #[test]
    fn the_score_rewards_fast_and_clean_mitigation() {
        let d = drill();
        let onset = 20.0;
        // Errors from 20 s until 30 s, clean after.
        let s: Vec<_> = (0..120)
            .map(|t| sec(t, 100.0, if (20..30).contains(&t) { 30.0 } else { 0.0 }))
            .collect();
        let fast = score(
            &d,
            onset,
            &s,
            &[DrillAction {
                at_s: 25.0,
                mitigation: "rollback".into(),
            }],
            |_| 0.0,
            900.0,
            1000.0,
        );
        assert_eq!(fast.notice_s, Some(5.0));
        assert_eq!(fast.mitigate_s, Some(10.0));
        assert!(fast.points >= 90, "{fast:?}");
        let never = score(
            &d,
            onset,
            &(0..120)
                .map(|t| sec(t, 100.0, if t >= 20 { 30.0 } else { 0.0 }))
                .collect::<Vec<_>>(),
            &[],
            |_| 0.0,
            900.0,
            1000.0,
        );
        assert_eq!((never.notice_s, never.mitigate_s), (None, None));
        assert!(never.points <= 10, "{never:?}");
        // Shedding counts the turned-away requests as failed.
        let shed = score(
            &d,
            onset,
            &(0..120)
                .map(|t| sec(t, if t >= 25 { 75.0 } else { 100.0 }, 0.0))
                .collect::<Vec<_>>(),
            &[DrillAction {
                at_s: 25.0,
                mitigation: "shed".into(),
            }],
            |t| if t >= 25 { 0.25 } else { 0.0 },
            900.0,
            1000.0,
        );
        assert!(
            shed.error_share > 0.2 && shed.error_share < 0.25,
            "{shed:?}"
        );
    }
}
