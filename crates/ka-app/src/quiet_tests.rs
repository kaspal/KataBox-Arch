//! The quiet check's rules: each fires on the design it is about, says the number the run
//! measured, and offers a change that really answers it.

use super::*;
use ka_core::registry;

fn node(id: &str, kind: &str, x: f64, y: f64, props: &[(&str, f64)]) -> Node {
    let kind: K = serde_json::from_value(serde_json::json!(kind)).unwrap();
    Node {
        id: id.into(),
        kind,
        flavour: registry().kind(kind).default_flavour,
        label: String::new(),
        position: Point { x, y },
        props: props
            .iter()
            .map(|(k, v)| ((*k).to_owned(), PropValue::Number(*v)))
            .collect(),
        group_id: None,
    }
}

fn design(nodes: Vec<Node>, edges: &[(&str, &str, P)]) -> Design {
    let mut d = Design::empty("d", "d");
    d.nodes = nodes;
    d.edges = edges
        .iter()
        .map(|(a, b, p)| Edge {
            id: format!("{a}-{b}"),
            from: (*a).into(),
            to: (*b).into(),
            protocol: *p,
        })
        .collect();
    d
}

/// Clients → load balancer → app servers → database.
fn web(rps: f64, app: f64, db_ms: f64) -> Design {
    design(
        vec![
            node("client", "client", 0.0, 0.0, &[("rps", rps)]),
            node("lb", "lb", 0.0, 170.0, &[("instances", 2.0)]),
            node("app", "app", 0.0, 340.0, &[("instances", app)]),
            node("db", "sql", 0.0, 510.0, &[("service_ms", db_ms)]),
        ],
        &[
            ("client", "lb", P::Http),
            ("lb", "app", P::Http),
            ("app", "db", P::Query),
        ],
    )
}

fn quiet(d: &Design) -> QuietCheck {
    check(d, &registry(), None, &|| false).expect("the design runs")
}
fn util(c: &QuietCheck, id: &str) -> u8 {
    c.loads.iter().find(|l| l.id == id).unwrap().util
}
fn fixed(c: &QuietCheck) -> &QuietFix {
    c.tip.as_ref().unwrap().fix.as_ref().unwrap()
}

#[test]
fn an_overloaded_service_gets_the_copies_it_needs() {
    let d = web(4000.0, 1.0, 1.0);
    let c = quiet(&d);
    match &c.tip.as_ref().unwrap().fact {
        QuietFact::OverLimit { part, util: u } => {
            assert_eq!(part, "app");
            assert_eq!(*u, util(&c, "app"));
            assert!(*u >= 85, "{u}");
        }
        f => panic!("{f:?}"),
    }
    assert_eq!(fixed(&c).kind, QuietFixKind::AddCopies);
    let mut after = quiet(&fixed(&c).design);
    // A part that turns requests away hides how much more is needed: at most a few steps.
    for _ in 0..3 {
        if util(&after, "app") < 85 {
            break;
        }
        after = quiet(&fixed(&after).design);
    }
    assert!(util(&after, "app") < 85, "{}", util(&after, "app"));
}

#[test]
fn a_busy_database_without_a_cache_gets_one_and_works_less() {
    let d = web(1000.0, 4.0, 55.0);
    let c = quiet(&d);
    let before = util(&c, "db");
    match &c.tip.as_ref().unwrap().fact {
        QuietFact::NoCache {
            part,
            util: u,
            reads_pct,
        } => {
            assert_eq!((part.as_str(), *u, *reads_pct), ("db", before, 90));
        }
        f => panic!("{f:?} at {before}%"),
    }
    let fix = fixed(&c);
    assert_eq!(fix.kind, QuietFixKind::AddCache);
    let cache = fix
        .design
        .nodes
        .iter()
        .find(|n| n.kind == K::Cache)
        .unwrap();
    assert!(
        fix.design
            .edges
            .iter()
            .any(|e| e.from == "app" && e.to == cache.id && e.protocol == P::Query)
    );
    let after = quiet(&fix.design);
    assert!(
        util(&after, "db") < before / 2,
        "{} → {}",
        before,
        util(&after, "db")
    );
}

#[test]
fn a_lone_database_is_said_with_what_its_loss_costs_and_a_replica_answers_it() {
    let d = web(200.0, 2.0, 2.0);
    let c = quiet(&d);
    match &c.tip.as_ref().unwrap().fact {
        QuietFact::SingleCopy { part, failed_pct } => {
            assert_eq!(part, "db");
            assert!(*failed_pct >= 90, "{failed_pct}");
        }
        f => panic!("{f:?}"),
    }
    let fix = fixed(&c);
    assert_eq!(fix.kind, QuietFixKind::AddReplica);
    assert!(
        fix.design
            .edges
            .iter()
            .any(|e| e.protocol == P::Replicate && e.from == "db")
    );
    // With the copy in place the same loss no longer stops the design, so there is no tip.
    assert_eq!(quiet(&fix.design).tip, None);
}

#[test]
fn a_slow_job_the_user_waits_for_moves_behind_a_queue() {
    let d = design(
        vec![
            node("client", "client", 0.0, 0.0, &[("rps", 20.0)]),
            node("app", "app", 0.0, 170.0, &[("instances", 2.0)]),
            node(
                "job",
                "worker",
                0.0,
                340.0,
                &[("instances", 8.0), ("service_ms", 900.0)],
            ),
            node("db", "sql", 0.0, 510.0, &[]),
        ],
        &[
            ("client", "app", P::Http),
            ("app", "job", P::Http),
            ("job", "db", P::Query),
        ],
    );
    let c = quiet(&d);
    match &c.tip.as_ref().unwrap().fact {
        QuietFact::SlowJob { part, ms } => {
            assert_eq!(part, "job");
            assert!((800.0..2000.0).contains(ms), "{ms}");
        }
        f => panic!("{f:?}"),
    }
    let fix = fixed(&c);
    assert_eq!(fix.kind, QuietFixKind::AddQueue);
    let q = fix
        .design
        .nodes
        .iter()
        .find(|n| n.kind == K::Queue)
        .unwrap();
    let has = |a: &str, b: &str, p: P| {
        fix.design
            .edges
            .iter()
            .any(|e| e.from == a && e.to == b && e.protocol == p)
    };
    assert!(has("app", &q.id, P::Publish) && has(&q.id, "job", P::Consume));
    assert!(!has("app", "job", P::Http));
}

#[test]
fn a_sound_design_gets_no_tip_and_a_broken_one_no_answer() {
    let mut d = web(200.0, 2.0, 2.0);
    d = fixed(&quiet(&d)).design.clone();
    let c = quiet(&d);
    assert_eq!(c.tip, None);
    assert!(c.cost_month > 0.0);
    assert_eq!(
        c.busiest.as_ref().map(|b| b.util),
        c.loads.iter().map(|l| l.util).max()
    );
    // Nothing leads from a client to a service: there is nothing to measure.
    assert_eq!(
        check(&Design::empty("e", "e"), &registry(), None, &|| false),
        None
    );
}

#[test]
fn a_problem_gets_the_fact_and_never_a_tip() {
    let dir = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../content/problems/url-shortener"
    );
    let def: ProblemDef =
        toml::from_str(&std::fs::read_to_string(format!("{dir}/problem.toml")).unwrap()).unwrap();
    let raw = std::fs::read_to_string(format!("{dir}/naive.kbarch")).unwrap();
    let d = crate::kbarch::parse(raw.as_bytes(), &registry()).unwrap();
    let c = check(&d, &registry(), Some(&def), &|| false).unwrap();
    assert_eq!(c.tip, None);
    assert!(c.busiest.unwrap().util > 0);
}

#[test]
fn the_same_design_is_measured_the_same_and_a_stopped_check_says_nothing() {
    let d = web(1000.0, 4.0, 55.0);
    assert_eq!(quiet(&d), quiet(&d));
    let left = std::cell::Cell::new(5);
    let stop = || {
        left.set(left.get() - 1);
        left.get() < 0
    };
    assert_eq!(check(&d, &registry(), None, &stop), None);
    assert!(left.get() < 0);
}

#[test]
fn new_parts_land_on_the_grid_and_on_free_ground() {
    let mut d = web(100.0, 2.0, 2.0);
    let r = registry();
    for _ in 0..12 {
        let near = d.nodes[3].position;
        add_node(&mut d, &r, K::Cache, near).unwrap();
    }
    for (i, a) in d.nodes.iter().enumerate().skip(4) {
        assert_eq!((a.position.x % GRID, a.position.y % GRID), (0.0, 0.0));
        for b in &d.nodes[..i] {
            let apart = (a.position.x - b.position.x).abs() >= CARD.0
                || (a.position.y - b.position.y).abs() >= CARD.1;
            assert!(apart, "{} on {}", a.id, b.id);
        }
    }
    let ids: std::collections::BTreeSet<_> = d.nodes.iter().map(|n| &n.id).collect();
    assert_eq!(ids.len(), d.nodes.len());
}

/// How long a check takes on the largest shipped design (`cargo test --release … -- --ignored`).
#[test]
#[ignore = "a measurement, not a check"]
fn time_on_the_largest_design() {
    let base = concat!(env!("CARGO_MANIFEST_DIR"), "/../../content/problems");
    let def: ProblemDef = toml::from_str(
        &std::fs::read_to_string(format!("{base}/ai-gpu-job-scheduler/problem.toml")).unwrap(),
    )
    .unwrap();
    let raw = std::fs::read(format!("{base}/ai-gpu-job-scheduler/twist-ten-x.kbarch")).unwrap();
    let d = crate::kbarch::parse(&raw, &registry()).unwrap();
    for (name, p) in [("problem", Some(&def)), ("sandbox", None)] {
        let t = std::time::Instant::now();
        let c = check(&d, &registry(), p, &|| false);
        println!(
            "{name}: {} ms, some {}",
            t.elapsed().as_millis(),
            c.is_some()
        );
    }
}
