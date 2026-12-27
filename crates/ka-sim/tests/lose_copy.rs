//! One copy of a card dies (`LoseCopy`, ADR 0041): what it had is lost, the others go on, and
//! routing notices like it notices a dead card.

mod common;

use common::*;
use ka_core::scenario::{ChaosEvent, Measure, Scenario, Selector, TypeKind};
use ka_core::{ComponentKind as K, Design, Flavour, PropValue, Protocol, registry};
use ka_sim::{RunResult, SimOptions, simulate};

const AT: f64 = 20.0;

fn run(d: &Design, s: &Scenario) -> RunResult {
    simulate(d, &registry(), s, 7, &SimOptions::default()).expect("the design runs")
}

fn by_id(id: &str) -> Selector {
    Selector {
        id: Some(id.into()),
        ..Selector::default()
    }
}

fn lose(s: &Scenario, id: &str) -> Scenario {
    let mut s = s.clone();
    s.chaos = vec![ChaosEvent::LoseCopy {
        target: by_id(id),
        at: AT,
    }];
    s
}

fn kill(s: &Scenario, id: &str) -> Scenario {
    let mut s = s.clone();
    s.chaos = vec![ChaosEvent::Kill {
        target: by_id(id),
        at: AT,
        for_s: None,
    }];
    s
}

fn errors(r: &RunResult, from: usize, to: usize) -> f64 {
    r.series[from..to].iter().map(|s| s.errors).sum()
}
fn requests(r: &RunResult, from: usize, to: usize) -> f64 {
    r.series[from..to].iter().map(|s| s.requests).sum()
}
fn set(d: &mut Design, id: &str, key: &str, v: f64) {
    let n = d.nodes.iter_mut().find(|n| n.id == id).unwrap();
    n.props.insert(key.into(), PropValue::Number(v));
}

/// client → balancer → one card of `app` servers → database.
fn site(app: f64, lb: f64) -> (Design, Scenario) {
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("lb", K::Lb, Flavour::Nginx, &[("instances", lb)]),
            node("app", K::App, Flavour::Go, &[("instances", app)]),
            node("db", K::Sql, Flavour::Postgresql, &[]),
        ],
        vec![
            edge("client", "lb", Protocol::Http),
            edge("lb", "app", Protocol::Http),
            edge("app", "db", Protocol::Query),
        ],
    );
    let s = scenario(
        2_000.0,
        60.0,
        vec![rtype("read", 1.0, &["edge?", "compute", "datastore"])],
    );
    (d, s)
}

#[test]
fn one_of_eight_servers_fails_its_share_until_the_checks_notice() {
    let (d, s) = site(8.0, 1.0);
    let calm = run(&d, &s);
    let r = run(&d, &lose(&s, "app"));
    // Nothing is different before.
    assert_eq!(r.series[..20], calm.series[..20]);
    // Two health checks (2 to 4 s): an eighth of the requests goes to the dead one.
    let share = errors(&r, 20, 22) / requests(&r, 20, 22);
    assert!((0.10..0.15).contains(&share), "{share}");
    assert_eq!(errors(&r, 25, 60), 0.0, "{:?}", &r.series[19..27]);
    // The seven that are left do the work of eight.
    let busy = |r: &RunResult| {
        let app = r.nodes.iter().find(|n| n.id == "app").unwrap();
        app.util_series[30..55].iter().sum::<f64>() / 25.0
    };
    let more = busy(&r) / busy(&calm);
    assert!((1.10..1.19).contains(&more), "{more}");
}

#[test]
fn a_card_with_one_copy_dies_whole() {
    let (d, s) = site(1.0, 1.0);
    for id in ["app", "lb", "db"] {
        assert_eq!(run(&d, &lose(&s, id)), run(&d, &kill(&s, id)), "{id}");
    }
}

#[test]
fn a_second_balancer_is_worth_it() {
    let (d, s) = site(4.0, 1.0);
    let alone = run(&d, &kill(&s, "lb")).error_rate;
    let (d, s) = site(4.0, 2.0);
    let pair = run(&d, &lose(&s, "lb")).error_rate;
    assert!((alone - 2.0 / 3.0).abs() < 0.01, "{alone}");
    // Half of the requests for the 2 to 4 seconds until it is noticed.
    assert!((0.01..0.04).contains(&pair), "{pair}");
}

#[test]
fn what_the_copy_was_doing_fails_and_nothing_else() {
    // Slow requests: each of the four servers holds about 100 of them.
    let (mut d, mut s) = site(4.0, 1.0);
    set(&mut d, "app", "service_ms", 1_000.0);
    set(&mut d, "app", "concurrency", 256.0);
    s.peak_rps = 400.0;
    s.request_types = vec![rtype("read", 1.0, &["edge?", "compute"])];
    let r = run(&d, &lose(&s, "app"));
    let fresh = 400.0 / 4.0; // a second's requests for the dead one
    let held = 400.0 / 4.0; // what it was working on
    let calm = run(&d, &s);
    let e = errors(&r, 20, 25);
    assert!(
        e > held + 2.0 * fresh * 0.8 && e < held + 4.0 * fresh * 1.2,
        "{e}"
    );
    // Afterwards only the few slow ones that time out on a calm day too.
    assert!(errors(&r, 25, 60) < errors(&calm, 25, 60) + 10.0);
}

#[test]
fn a_request_that_waits_for_a_call_goes_with_its_server() {
    // The server's own work is short; the database takes long.
    let (mut d, mut s) = site(4.0, 1.0);
    set(&mut d, "app", "concurrency", 256.0);
    set(&mut d, "db", "service_ms", 1_000.0);
    set(&mut d, "db", "concurrency", 1_000.0);
    s.peak_rps = 400.0;
    let r = run(&d, &lose(&s, "app"));
    let calm = run(&d, &s);
    let e = errors(&r, 20, 25);
    assert!(e > 100.0 + 200.0 * 0.8, "{e}");
    assert!(errors(&r, 25, 60) < errors(&calm, 25, 60) + 20.0);
}

#[test]
fn a_workers_messages_come_back_and_none_is_lost() {
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("app", K::App, Flavour::Go, &[("instances", 2.0)]),
            node(
                "queue",
                K::Queue,
                Flavour::Sqs,
                &[("visibility_timeout_s", 5.0)],
            ),
            node("worker", K::Worker, Flavour::Celery, &[("instances", 4.0)]),
            node("store", K::Nosql, Flavour::Dynamodb, &[]),
        ],
        vec![
            edge("client", "app", Protocol::Http),
            edge("app", "queue", Protocol::Publish),
            edge("queue", "worker", Protocol::Consume),
            edge("worker", "store", Protocol::Query),
        ],
    );
    let mut t = rtype(
        "event",
        1.0,
        &["compute", "broker", "worker", "datastore:write"],
    );
    t.measure = Measure::Completion;
    let s = scenario(150.0, 60.0, vec![t]);
    let r = run(&d, &lose(&s, "worker"));
    assert_eq!((r.errors, r.lost, r.dead_lettered), (0.0, 0.0, 0.0));
    // About a quarter of the messages being worked on then: some, never all.
    assert!(r.retried >= 1.0 && r.retried < 16.0, "{}", r.retried);
    assert!(
        r.completion.unwrap().p95_ms < 1_000.0,
        "three workers keep up"
    );
}

#[test]
fn a_cache_node_takes_its_keys_with_it() {
    let (mut d, mut s) = golden_b(6_000.0);
    s.duration_s = 60.0;
    set(&mut d, "cache", "nodes", 4.0);
    let db = |r: &RunResult, from: usize, to: usize| {
        r.nodes
            .iter()
            .filter(|n| n.kind == K::Sql)
            .map(|n| n.util_series[from..to].iter().sum::<f64>())
            .sum::<f64>()
    };
    let hash = |d: &mut Design, how: &str| {
        let n = d.nodes.iter_mut().find(|n| n.id == "cache").unwrap();
        n.props
            .insert("hashing".into(), PropValue::Text(how.to_owned()));
    };
    hash(&mut d, "consistent");
    let ring = run(&d, &lose(&s, "cache"));
    hash(&mut d, "modulo");
    let modulo = run(&d, &lose(&s, "cache"));
    let calm = run(&d, &s);
    // Losing one of four hurts less than losing the whole cache, and with a ring only the lost
    // keys move.
    let whole = run(&d, &kill(&s, "cache"));
    assert!(
        ring.error_rate < whole.error_rate,
        "{} {}",
        ring.error_rate,
        whole.error_rate
    );
    assert!(db(&ring, 24, 34) > db(&calm, 24, 34));
    assert!(db(&modulo, 24, 34) > db(&ring, 24, 34));
}

#[test]
fn a_coordination_service_needs_its_majority() {
    let locks = |members: f64| {
        let d = design(
            vec![
                node("client", K::Client, Flavour::Web, &[]),
                node("app", K::App, Flavour::Go, &[("instances", 2.0)]),
                node("locks", K::Coord, Flavour::Etcd, &[("instances", members)]),
                node("db", K::Sql, Flavour::Postgresql, &[]),
            ],
            vec![
                edge("client", "app", Protocol::Http),
                edge("app", "locks", Protocol::Query),
                edge("app", "db", Protocol::Query),
            ],
        );
        let s = scenario(
            200.0,
            60.0,
            vec![rtype("book", 1.0, &["compute", "lock", "datastore:write"])],
        );
        run(&d, &lose(&s, "locks"))
    };
    // Three: two are a majority, once they have a leader again (1 s).
    let three = locks(3.0);
    assert!(
        errors(&three, 20, 22) > 100.0,
        "{:?}",
        &three.series[19..24]
    );
    assert_eq!(errors(&three, 23, 60), 0.0, "{:?}", &three.series[19..26]);
    // Two: one is not a majority of two. The lease that was given out runs to its end (10 s),
    // and then nobody gets a lock any more.
    let two = locks(2.0);
    assert!(errors(&two, 31, 60) > 0.98 * requests(&two, 31, 60));
}

#[test]
fn a_gateway_copy_drops_its_connections_and_they_come_back() {
    let make = |instances: f64| {
        let d = design(
            vec![
                node("client", K::Client, Flavour::Web, &[]),
                node(
                    "ws",
                    K::Ws,
                    Flavour::SocketIo,
                    &[("instances", instances), ("max_connections", 50_000.0)],
                ),
                node("app", K::App, Flavour::Go, &[]),
            ],
            vec![
                edge("client", "ws", Protocol::Ws),
                edge("client", "app", Protocol::Http),
            ],
        );
        let mut fans = rtype("fans", 0.0, &["edge"]);
        fans.kind = TypeKind::Connection;
        fans.connected = 60_000.0;
        fans.push_rps = 0.05;
        let s = scenario(100.0, 60.0, vec![fans, rtype("api", 1.0, &["compute"])]);
        run(&d, &lose(&s, "ws"))
    };
    // Four gateways: a quarter drops, and three have room for all.
    let four = make(4.0);
    assert!(
        (0.70..0.95).contains(&four.connected_min),
        "{}",
        four.connected_min
    );
    // Two: the one that is left holds 50,000 of the 60,000, and the rest is refused.
    let two = make(2.0);
    assert!(two.connected_min < 0.6, "{}", two.connected_min);
    assert!(two.conn_drops > four.conn_drops);
}

#[test]
fn a_batch_machine_gives_its_tasks_to_the_others() {
    let d = design(
        vec![node(
            "spark",
            K::Batch,
            Flavour::SparkEmr,
            &[("instances", 4.0)],
        )],
        vec![],
    );
    let mut t = rtype("etl", 0.0, &[]);
    t.kind = TypeKind::Job;
    t.job = Some(ka_core::scenario::JobSpec {
        work_units: 1_600.0,
        tasks: 400,
        skew: 0.0,
        starts: vec![0.0],
        gpu: false,
    });
    let s = scenario(0.0, 600.0, vec![t]);
    let calm = run(&d, &s);
    let r = run(&d, &lose(&s, "spark"));
    let time = |r: &RunResult| r.jobs[0].completion_s.expect("the job finished");
    assert_eq!(r.tasks_retried, 4.0, "one machine's four executors");
    let slower = time(&r) / time(&calm);
    assert!((1.15..1.45).contains(&slower), "{slower}");
    // The whole cluster gone for good: the run ends, and the job doesn't.
    let mut one = d.clone();
    set(&mut one, "spark", "instances", 1.0);
    assert_eq!(run(&one, &lose(&s, "spark")).jobs[0].completion_s, None);
    assert_eq!(run(&d, &kill(&s, "spark")).jobs[0].completion_s, None);
}

#[test]
fn the_same_loss_is_the_same_run_and_has_no_written_form() {
    let (d, s) = site(8.0, 2.0);
    let s = lose(&s, "app");
    assert_eq!(run(&d, &s), run(&d, &s));
    // A problem, a pack or a page can't ask for it.
    assert!(serde_json::to_string(&s).is_err());
    let named = r#"{ "lose_copy": { "id": "app", "at": 20 } }"#;
    assert!(serde_json::from_str::<ChaosEvent>(named).is_err());
}
