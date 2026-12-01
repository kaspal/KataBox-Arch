//! N7 simulator addition for game days (ADR 0023): `scale` chaos, an operator scaling a
//! kind of card by hand at a moment of the run.

mod common;

use common::*;
use ka_core::scenario::{ChaosEvent, Scenario, Selector};
use ka_core::{ComponentKind as K, Design, Flavour, Protocol, registry};
use ka_sim::{RunResult, SimOptions, simulate};

fn run(d: &Design, s: &Scenario, seed: u64) -> RunResult {
    simulate(d, &registry(), s, seed, &SimOptions::default()).expect("the design runs")
}

/// client → 2 small App Servers → PostgreSQL, at more traffic than two instances serve.
fn overloaded() -> (Design, Scenario) {
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node(
                "app",
                K::App,
                Flavour::Go,
                &[("instances", 2.0), ("concurrency", 16.0)],
            ),
            node("db", K::Sql, Flavour::Postgresql, &[("instances", 4.0)]),
        ],
        vec![
            edge("client", "app", Protocol::Http),
            edge("app", "db", Protocol::Query),
        ],
    );
    (
        d,
        scenario(
            6000.0,
            60.0,
            vec![rtype("read", 1.0, &["compute", "datastore"])],
        ),
    )
}

fn scale(x: f64, at: f64) -> ChaosEvent {
    ChaosEvent::Scale {
        target: Selector {
            kind: Some(K::App),
            all: true,
            ..Default::default()
        },
        x,
        at,
    }
}

fn errors_in(r: &RunResult, from: u32, to: u32) -> f64 {
    r.series
        .iter()
        .filter(|s| s.t >= from && s.t < to)
        .map(|s| s.errors)
        .sum()
}

#[test]
fn scaling_out_mid_run_relieves_the_card_from_that_moment() {
    let (d, mut s) = overloaded();
    let before = run(&d, &s, 3);
    assert!(
        errors_in(&before, 30, 60) > 0.0,
        "two instances can't keep up: {}",
        before.error_rate
    );
    s.chaos.push(scale(4.0, 30.0));
    let after = run(&d, &s, 3);
    // Identical up to the moment, better after it.
    assert_eq!(
        serde_json::to_string(&before.series[..30]).unwrap(),
        serde_json::to_string(&after.series[..30]).unwrap()
    );
    assert!(
        errors_in(&after, 35, 60) < errors_in(&before, 35, 60) / 10.0,
        "{} vs {}",
        errors_in(&after, 35, 60),
        errors_in(&before, 35, 60)
    );
    // The extra instances are billed for the time they ran (as autoscaled instances are:
    // from the moment to the end of the run's drain), so less than 4× for the whole run.
    let app = |r: &RunResult| r.nodes.iter().find(|n| n.id == "app").unwrap().cost_month;
    let (c0, c1) = (app(&before), app(&after));
    assert!(c1 > c0 * 2.0 && c1 < c0 * 3.5, "{c0} → {c1}");
}

#[test]
fn a_scale_event_is_deterministic_and_x_one_changes_nothing() {
    let (d, mut s) = overloaded();
    let plain = run(&d, &s, 9);
    s.chaos.push(scale(1.0, 20.0));
    let same = run(&d, &s, 9);
    assert_eq!(plain.series, same.series);
    assert_eq!(plain.error_rate, same.error_rate);
    s.chaos.push(scale(3.0, 25.0));
    assert_eq!(
        serde_json::to_string(&run(&d, &s, 9)).unwrap(),
        serde_json::to_string(&run(&d, &s, 9)).unwrap()
    );
}

/// An autoscaling group's later decisions keep an operator's hand scale-out as a floor.
#[test]
fn the_autoscaler_keeps_a_hand_scale_out() {
    use ka_core::{Group, GroupKind, Point, PropValue, Scaling, Size};
    use std::collections::BTreeMap;
    let mut d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[("rps", 600.0)]),
            node(
                "app",
                K::App,
                Flavour::Go,
                &[
                    ("instances", 2.0),
                    ("concurrency", 8.0),
                    ("service_ms", 20.0),
                ],
            ),
        ],
        vec![edge("client", "app", Protocol::Http)],
    );
    let props: BTreeMap<String, PropValue> = [
        ("min_instances", 1.0),
        ("max_instances", 8.0),
        ("target_util", 60.0),
        ("scale_delay_s", 5.0),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_owned(), PropValue::Number(v)))
    .collect();
    d.groups.push(Group {
        id: "asg".into(),
        kind: GroupKind::Autoscale,
        label: "web tier".into(),
        position: Point { x: 0.0, y: 0.0 },
        size: Size { w: 400.0, h: 300.0 },
        parent_id: None,
        scaling: Some(Scaling {
            flavour: Flavour::KubernetesHpa,
            props,
        }),
        region_tag: None,
        mesh: None,
    });
    d.nodes[1].group_id = Some("asg".into());
    let mut s = scenario(0.0, 90.0, vec![rtype("call", 1.0, &["compute"])]);
    let plain = run(&d, &s, 1);
    s.chaos.push(ChaosEvent::Scale {
        target: Selector {
            id: Some("app".into()),
            ..Default::default()
        },
        x: 4.0,
        at: 30.0,
    });
    let scaled = run(&d, &s, 1);
    let util =
        |r: &RunResult, t: usize| r.nodes.iter().find(|n| n.id == "app").unwrap().util_series[t];
    // Without the floor the policy would scale the idle extra instances back in, one a tick.
    for t in [60, 85] {
        assert!(
            util(&scaled, t) < util(&plain, t) * 0.6,
            "t={t}: {} vs {}",
            util(&scaled, t),
            util(&plain, t)
        );
    }
}
