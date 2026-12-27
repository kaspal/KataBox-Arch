use super::*;
use ka_core::{Edge, Node, Point, PropValue, registry};

fn problem(tests: &str) -> ProblemDef {
    toml::from_str(&format!(
        r#"
id = "demo"
number = 1
set = 1
difficulty = "easy"
title = "Demo"
title_es = "Demo"
teaches = "Scaling"
teaches_es = "Escalar"
[nfr]
peak_rps = 400
p95_ms = 100
availability = 0.999
budget_usd = 2000
[[request_types]]
id = "read"
share = 1.0
route = ["edge?", "compute", "datastore"]
[pass]
error_rate = 0.001
{tests}"#
    ))
    .unwrap()
}

const CALM: &str = r#"
[[tests]]
id = "normal"
name = "Normal day"
name_es = "Un dia normal"
duration_s = 60
"#;

fn killed(id: &str, own: &str) -> String {
    format!(
        r#"
[[tests]]
id = "{id}"
name = "A part dies"
name_es = "Muere"
hidden = true
duration_s = 60
chaos = [ {{ kill = {{ role = "primary", at = 20 }} }} ]
{own}
"#
    )
}

fn node(id: &str, kind: K, props: &[(&str, f64)]) -> Node {
    Node {
        id: id.into(),
        kind,
        flavour: registry().kind(kind).default_flavour,
        label: String::new(),
        position: Point { x: 0.0, y: 0.0 },
        props: props
            .iter()
            .map(|(k, v)| ((*k).to_owned(), PropValue::Number(*v)))
            .collect(),
        group_id: None,
    }
}

fn design(nodes: Vec<Node>, wires: &[(&str, &str, P)]) -> Design {
    let mut d = Design::empty("d", "D");
    d.nodes = nodes;
    d.edges = wires
        .iter()
        .enumerate()
        .map(|(i, (a, b, p))| Edge {
            id: format!("e{i}"),
            from: (*a).into(),
            to: (*b).into(),
            protocol: *p,
        })
        .collect();
    d
}

const GO: &(dyn Fn() -> bool + Sync) = &|| false;

/// client -> balancer -> `apps` servers -> primary (-> replica)
fn site(apps: f64, replica: bool) -> Design {
    let mut nodes = vec![
        node("client", K::Client, &[]),
        node("lb", K::Lb, &[]),
        node("app", K::App, &[("instances", apps)]),
        node("db", K::Sql, &[]),
    ];
    let mut wires = vec![
        ("client", "lb", P::Http),
        ("lb", "app", P::Http),
        ("app", "db", P::Query),
    ];
    if replica {
        nodes.push(node("copy", K::Sql, &[]));
        wires.push(("app", "copy", P::Query));
        wires.push(("db", "copy", P::Replicate));
    }
    design(nodes, &wires)
}

#[test]
fn every_part_that_exists_once_is_asked_about_worst_first() {
    let (def, d, r) = (problem(CALM), site(4.0, false), registry());
    let l = Losses::new(&def, &d, &r, GO).unwrap().unwrap();
    assert_eq!(
        l.parts,
        [("lb".into(), 1), ("app".into(), 4), ("db".into(), 1)]
    );
    assert_eq!(
        l.skipped,
        [Skipped {
            part: "client".into(),
            why: LeftOut::Client
        }]
    );
    let asked = l.alone(GO).unwrap();
    // The servers are four: no question. Both others stop everything for 40 of 60 seconds.
    assert_eq!(asked.len(), 2);
    for a in &asked {
        assert!((a.failed - 2.0 / 3.0).abs() < 0.02, "{a:?}");
        assert_eq!((a.outcome, a.copies), (Outcome::Stops, 1));
    }
    assert!(asked[0].failed >= asked[1].failed);
    // The same again, whatever thread did it.
    assert_eq!(l.alone(GO).unwrap(), asked);
}

#[test]
fn a_part_whose_loss_the_design_survives_brings_no_question() {
    let (def, d, r) = (problem(CALM), site(4.0, true), registry());
    let l = Losses::new(&def, &d, &r, GO).unwrap().unwrap();
    let asked: Vec<_> = l.alone(GO).unwrap().into_iter().map(|a| a.part).collect();
    assert_eq!(asked, ["lb"], "the replica takes over from the primary");
    // One of four servers: a moment, and the others are busier.
    let one = l.lose("app", 4, GO).unwrap();
    assert!(one.survives && one.failed > 0.0, "{one:?}");
    assert_eq!(one.outcome, Outcome::Nothing);
}

#[test]
fn work_in_the_background_that_nobody_does_counts() {
    let def = problem(
        r#"
[[request_types]]
id = "job"
share = 0.2
route = ["edge?", "compute", "broker", "worker", "datastore:write"]
measure = "completion"
[[tests]]
id = "normal"
name = "Normal day"
name_es = "Un dia normal"
duration_s = 60
"#,
    );
    let mut d = site(4.0, true);
    d.nodes.push(node("queue", K::Queue, &[]));
    d.nodes
        .push(node("worker", K::Worker, &[("instances", 1.0)]));
    for (i, (a, b, p)) in [
        ("app", "queue", P::Publish),
        ("queue", "worker", P::Consume),
        ("worker", "db", P::Query),
    ]
    .into_iter()
    .enumerate()
    {
        d.edges.push(Edge {
            id: format!("w{i}"),
            from: a.into(),
            to: b.into(),
            protocol: p,
        });
    }
    let r = registry();
    let l = Losses::new(&def, &d, &r, GO).unwrap().unwrap();
    let w = l.lose("worker", 1, GO).unwrap();
    assert!(w.failed < 0.02, "no user sees an error: {w:?}");
    // A sixth of all requests are jobs, and 40 of 60 seconds of them wait for nobody.
    assert!(w.undone > 0.08, "{w:?}");
    assert_eq!((w.survives, w.outcome), (false, Outcome::WorkStops));
    // Two of them: the other one does it.
    let mut two = d.clone();
    let i = two.nodes.iter().position(|n| n.id == "worker").unwrap();
    two.nodes[i]
        .props
        .insert("instances".into(), PropValue::Number(2.0));
    let l = Losses::new(&def, &two, &r, GO).unwrap().unwrap();
    assert!(l.lose("worker", 2, GO).unwrap().survives);
    // The queue keeps its own copies.
    assert!(
        l.skipped
            .iter()
            .any(|s| s.part == "queue" && s.why == LeftOut::OwnCopies)
    );
}

#[test]
fn what_may_fail_comes_from_the_problems_own_incidents() {
    let share = |tests: &str| may_fail(&problem(tests)).share;
    // No incident, or one that says nothing about it: 2%.
    assert_eq!(share(CALM), 0.02);
    assert_eq!(share(&format!("{CALM}{}", killed("a", ""))), 0.02);
    // Its own words count, the strictest that is not 0.
    let two = format!(
        "{CALM}{}{}{}",
        killed("a", "pass = { error_rate = 0.05 }"),
        killed("b", "pass = { error_rate = 0.03 }"),
        killed("c", "pass = { error_rate = 0.0 }"),
    );
    assert_eq!(share(&two), 0.03);
    let by_uptime = format!("{CALM}{}", killed("a", "pass = { availability = 0.96 }"));
    assert!((share(&by_uptime) - 0.04).abs() < 1e-9);
    // Lost messages count only where the problem limits them.
    assert_eq!(may_fail(&problem(CALM)).lost, None);
}

#[test]
fn the_loss_happens_on_the_calm_visible_test() {
    let first_is_an_incident = format!(
        "{}{CALM}",
        killed("a", "").replace("hidden = true", "hidden = false")
    );
    let def = problem(&first_is_an_incident);
    let t = calm_test(&def).unwrap();
    assert_eq!((t.id.as_str(), loss_at(t)), ("normal", 20.0));
}

#[test]
fn a_design_that_cannot_run_has_nothing_to_lose_and_stop_stops() {
    let (def, r) = (problem(CALM), registry());
    let empty = Design::empty("d", "D");
    assert!(Losses::new(&def, &empty, &r, GO).unwrap().is_none());
    let d = site(4.0, false);
    assert!(Losses::new(&def, &d, &r, &|| true).is_err());
    let l = Losses::new(&def, &d, &r, GO).unwrap().unwrap();
    assert_eq!(l.alone(&|| true).unwrap_err(), Stopped);
}

#[test]
fn who_spreads_the_traffic() {
    let r = registry();
    let def = problem(CALM);
    let ask = |d: &Design| no_balancer(d, &r, &def);
    // Several servers behind one arrow; also the number the product starts with.
    let direct = |props: &[(&str, f64)]| {
        design(
            vec![
                node("client", K::Client, &[]),
                node("app", K::App, props),
                node("db", K::Sql, &[]),
            ],
            &[("client", "app", P::Http), ("app", "db", P::Query)],
        )
    };
    let eight = ask(&direct(&[("instances", 8.0)])).unwrap();
    assert_eq!((eight.servers, eight.copies), (vec!["app".to_owned()], 8));
    let default = r.kind(K::App).prop("instances").unwrap().default.clone();
    assert_eq!(
        ask(&direct(&[])).map(|n| f64::from(n.copies)),
        match default {
            PropValue::Number(v) if v >= 2.0 => Some(v),
            _ => None,
        }
    );
    assert_eq!(ask(&direct(&[("instances", 1.0)])), None);
    // Something that spreads is in front.
    assert_eq!(ask(&site(8.0, false)), None);
    // Two cards of one server each, also behind a firewall, which only passes requests on.
    let two = design(
        vec![
            node("client", K::Client, &[]),
            node("waf", K::Waf, &[]),
            node("a", K::App, &[("instances", 1.0)]),
            node("b", K::App, &[("instances", 1.0)]),
            node("db", K::Sql, &[]),
        ],
        &[
            ("client", "waf", P::Http),
            ("waf", "a", P::Http),
            ("waf", "b", P::Http),
            ("a", "db", P::Query),
            ("b", "db", P::Query),
        ],
    );
    let n = ask(&two).unwrap();
    assert_eq!((n.servers, n.copies), (vec!["a".to_owned(), "b".into()], 2));
}

/// Strict mode loses every part once: a card that exists once dies, a card with several copies
/// loses one, and a second card of a kind is a part of its own.
#[test]
fn strict_mode_tries_every_part_and_the_ordinary_tests() {
    let (def, r) = (problem(CALM), registry());
    let go = || false;
    let s = strict(&def, &site(4.0, false), &r, None, &go)
        .unwrap()
        .unwrap();
    assert!(s.tests_passed && !s.passed, "{s:?}");
    let of = |id: &str| s.losses.iter().find(|l| l.part == id).unwrap();
    assert_eq!((of("app").copies, of("app").survives), (4, true));
    assert_eq!((of("db").copies, of("db").survives), (1, false));
    assert!(s.skipped.iter().any(|x| x.why == LeftOut::Client));
    assert_eq!((s.at_s, s.may.share), (20.0, 0.02));

    // With a second balancer and a replica everything survives.
    let mut d = site(4.0, true);
    for n in d.nodes.iter_mut().filter(|n| n.kind == K::Lb) {
        n.props.insert("instances".into(), PropValue::Number(2.0));
    }
    let s = strict(&def, &d, &r, None, &go).unwrap().unwrap();
    assert!(s.passed, "{s:?}");
    assert_eq!(s.losses.len(), d.nodes.len() - s.skipped.len());

    // The same design over the budget survives, and still doesn't pass.
    let mut poor = problem(CALM);
    poor.nfr.budget_usd = 10.0;
    let s = strict(&poor, &d, &r, None, &go).unwrap().unwrap();
    assert!(s.losses.iter().all(|l| l.survives) && !s.tests_passed && !s.passed);
    // A verdict that is known already is taken as it is.
    let known = Some(Ordinary {
        passed: true,
        cost_month: 7.0,
    });
    let s = strict(&poor, &d, &r, known, &go).unwrap().unwrap();
    assert!(s.passed && s.cost_month == 7.0);
    assert_eq!(strict(&def, &d, &r, None, &|| true), Err(Stopped));
}
