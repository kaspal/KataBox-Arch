//! P0 simulator additions for the problem expansion (ADR 0016): cache nodes and consistent
//! hashing (`cache_nodes` chaos), and schema changes checked by a schema registry
//! (`schema_change` chaos, `schema_check` brokers).

mod common;

use common::*;
use ka_core::scenario::{ChaosEvent, KeySkew, Measure, Scenario, Selector};
use ka_core::{ComponentKind as K, Design, Flavour, PropValue, Protocol, registry};
use ka_sim::{RunResult, SimOptions, simulate};

fn run(d: &Design, s: &Scenario, seed: u64) -> RunResult {
    simulate(d, &registry(), s, seed, &SimOptions::default()).expect("the design runs")
}

fn served(r: &RunResult, id: &str) -> f64 {
    r.nodes.iter().find(|n| n.id == id).expect("node").served
}

fn set_text(d: &mut Design, id: &str, key: &str, v: &str) {
    let n = d.nodes.iter_mut().find(|n| n.id == id).expect("node");
    n.props.insert(key.into(), PropValue::Text(v.into()));
}

fn by_id(id: &str) -> Selector {
    Selector {
        id: Some(id.into()),
        ..Default::default()
    }
}

// --- Cache nodes and hashing ------------------------------------------------------------

/// client → app → cache-aside (8 nodes) → PostgreSQL; 2,000 reads a second over 50k keys.
fn cached(hashing: &str) -> (Design, Scenario) {
    let mut d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("app", K::App, Flavour::Go, &[("instances", 4.0)]),
            node(
                "cache",
                K::Cache,
                Flavour::Redis,
                &[("memory_gb", 16.0), ("ttl_s", 3600.0), ("nodes", 8.0)],
            ),
            node("db", K::Sql, Flavour::Postgresql, &[]),
        ],
        vec![
            edge("client", "app", Protocol::Http),
            edge("app", "cache", Protocol::Query),
            edge("app", "db", Protocol::Query),
        ],
    );
    set_text(&mut d, "cache", "hashing", hashing);
    let mut read = rtype("read", 1.0, &["compute", "cache?", "datastore"]);
    read.key_space = 50_000;
    read.key_skew = Some(KeySkew { zipf: 0.9 });
    (d, scenario(2000.0, 40.0, vec![read]))
}

fn add_node(at: f64) -> ChaosEvent {
    ChaosEvent::CacheNodes {
        target: by_id("cache"),
        at,
        nodes: 9,
        for_s: None,
    }
}

#[test]
fn without_a_node_change_the_hashing_changes_nothing() {
    let (a, s) = cached("modulo");
    let (b, _) = cached("consistent");
    let (ra, rb) = (run(&a, &s, 7), run(&b, &s, 7));
    assert_eq!(
        serde_json::to_string(&ra).unwrap(),
        serde_json::to_string(&rb).unwrap()
    );
}

#[test]
fn adding_a_node_with_modulo_hashing_sends_most_keys_to_the_database() {
    let (m, mut s) = cached("modulo");
    let (c, _) = cached("consistent");
    let calm = run(&m, &s, 7);
    s.chaos.push(add_node(20.0));
    let (rm, rc) = (run(&m, &s, 7), run(&c, &s, 7));
    let base = served(&calm, "db");
    let (dm, dc) = (served(&rm, "db") - base, served(&rc, "db") - base);
    // 8 → 9 nodes: modulo moves about 8/9 of the keys, a ring about 1/9.
    assert!(dm > 3.0 * dc, "modulo {dm} vs consistent {dc} extra reads");
    assert!(dc > 0.0, "a ring still moves the new node's share: {dc}");
}

#[test]
fn the_moved_share_follows_the_hashing() {
    // Through a whole flush the database sees every miss; a rehash with a ring is a
    // fraction of that.
    let (c, mut s) = cached("consistent");
    let calm = run(&c, &s, 3);
    let mut flush = s.clone();
    flush.chaos.push(ChaosEvent::Flush {
        target: by_id("cache"),
        at: 20.0,
    });
    s.chaos.push(add_node(20.0));
    let base = served(&calm, "db");
    let full = served(&run(&c, &flush, 3), "db") - base;
    let ring = served(&run(&c, &s, 3), "db") - base;
    let share = ring / full;
    assert!(
        (0.04..0.25).contains(&share),
        "ring moved {share} of a flush"
    );
}

#[test]
fn losing_a_node_for_a_while_moves_keys_twice() {
    let (c, mut s) = cached("consistent");
    let calm = run(&c, &s, 5);
    s.chaos.push(ChaosEvent::CacheNodes {
        target: by_id("cache"),
        at: 10.0,
        nodes: 7,
        for_s: Some(10.0),
    });
    let mut once = s.clone();
    if let ChaosEvent::CacheNodes { for_s, .. } = &mut once.chaos[0] {
        *for_s = None;
    }
    let base = served(&calm, "db");
    let twice = served(&run(&c, &s, 5), "db") - base;
    let one = served(&run(&c, &once, 5), "db") - base;
    assert!(
        twice > one,
        "the node coming back moves keys again: {twice} vs {one}"
    );
}

#[test]
fn cache_node_changes_are_deterministic() {
    let (m, mut s) = cached("modulo");
    s.chaos.push(add_node(15.0));
    let a = serde_json::to_string(&run(&m, &s, 11)).unwrap();
    for _ in 0..5 {
        assert_eq!(a, serde_json::to_string(&run(&m, &s, 11)).unwrap());
    }
}

// --- Schema changes ---------------------------------------------------------------------

/// client → producer → stream → consumer → NoSQL, measured at completion.
fn pipeline(check: bool) -> (Design, Scenario) {
    let mut stream = node("events", K::Stream, Flavour::Kafka, &[("partitions", 48.0)]);
    if check {
        stream
            .props
            .insert("schema_check".into(), PropValue::Bool(true));
    }
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("producer", K::App, Flavour::Go, &[("instances", 2.0)]),
            stream,
            node(
                "consumer",
                K::Worker,
                Flavour::Celery,
                &[("instances", 4.0), ("service_ms", 10.0)],
            ),
            node("table", K::Nosql, Flavour::Dynamodb, &[]),
        ],
        vec![
            edge("client", "producer", Protocol::Http),
            edge("producer", "events", Protocol::Publish),
            edge("events", "consumer", Protocol::Consume),
            edge("consumer", "table", Protocol::Query),
        ],
    );
    let mut ev = rtype(
        "event",
        1.0,
        &["compute", "broker", "worker", "datastore:write"],
    );
    ev.measure = Measure::Completion;
    (d, scenario(200.0, 40.0, vec![ev]))
}

fn bad_deploy(share: f64) -> ChaosEvent {
    ChaosEvent::SchemaChange {
        target: by_id("producer"),
        at: 10.0,
        share,
        for_s: Some(10.0),
    }
}

#[test]
fn an_incompatible_schema_blocks_the_stream_s_consumers() {
    let (d, mut s) = pipeline(false);
    let calm = run(&d, &s, 7);
    s.chaos.push(bad_deploy(0.05));
    let r = run(&d, &s, 7);
    // The stream keeps retrying records nobody can read: its partitions stall and the
    // completion time grows by tens of seconds, yet the producer saw no error.
    let (p, p0) = (
        r.completion.unwrap().p95_ms,
        calm.completion.unwrap().p95_ms,
    );
    assert!(p > 10.0 * p0, "stalled: {p} vs {p0}");
    assert!(r.error_rate < 0.001, "producers saw {}", r.error_rate);
}

#[test]
fn a_schema_check_refuses_incompatible_messages_at_publish() {
    let (d, mut s) = pipeline(true);
    let calm = run(&d, &s, 7);
    s.chaos.push(bad_deploy(0.05));
    let r = run(&d, &s, 7);
    // About 5% of 10 s of 40 s of traffic fails at the producer, visible at once...
    assert!(
        (0.005..0.03).contains(&r.error_rate),
        "refused at publish: {}",
        r.error_rate
    );
    // ...and the pipeline keeps flowing.
    let (p, p0) = (
        r.completion.unwrap().p95_ms,
        calm.completion.unwrap().p95_ms,
    );
    assert!(p < 3.0 * p0 + 50.0, "flowing: {p} vs {p0}");
    assert!(served(&r, "events") < served(&calm, "events"));
}

#[test]
fn without_a_schema_change_schema_check_changes_nothing() {
    let (a, s) = pipeline(false);
    let (b, _) = pipeline(true);
    assert_eq!(
        serde_json::to_string(&run(&a, &s, 9)).unwrap(),
        serde_json::to_string(&run(&b, &s, 9)).unwrap()
    );
}

#[test]
fn a_queue_dead_letters_incompatible_messages() {
    let (mut d, mut s) = pipeline(false);
    let n = d.nodes.iter_mut().find(|n| n.id == "events").unwrap();
    n.kind = K::Queue;
    n.flavour = Flavour::Sqs;
    n.props.clear();
    d.nodes.push(node("dead", K::Dlq, Flavour::Generic, &[]));
    d.edges.push(edge("events", "dead", Protocol::Publish));
    s.chaos.push(bad_deploy(1.0));
    let r = run(&d, &s, 7);
    // 10 s × 200 messages a second, all unreadable: retried, then dead-lettered.
    assert!(
        (1500.0..2500.0).contains(&r.dead_lettered),
        "{}",
        r.dead_lettered
    );
    assert_eq!(r.lost, 0.0);
}

// --- Stability (release gate, as `stability.rs`) -----------------------------------------

#[test]
#[ignore = "release gate check"]
fn p0_features_run_byte_identically_a_hundred_times() {
    let (m, mut s) = cached("modulo");
    s.chaos.push(add_node(15.0));
    let (p, mut ps) = pipeline(true);
    ps.chaos.push(bad_deploy(0.05));
    for (name, d, sc) in [("cache_nodes", m, s), ("schema_change", p, ps)] {
        let first = serde_json::to_string(&run(&d, &sc, 42)).unwrap();
        for i in 1..100 {
            assert_eq!(
                first,
                serde_json::to_string(&run(&d, &sc, 42)).unwrap(),
                "{name}: run {i} differs"
            );
        }
        println!("{name}: 100 identical runs");
    }
}

#[test]
#[ignore = "release gate check"]
fn p0_lessons_hold_on_every_one_of_a_hundred_seeds() {
    let (m, mut s) = cached("modulo");
    let (c, _) = cached("consistent");
    let calm = cached("modulo").1;
    s.chaos.push(add_node(20.0));
    let (p, mut ps) = pipeline(false);
    let (pc, _) = pipeline(true);
    ps.chaos.push(bad_deploy(0.05));
    let mut refused = Vec::new();
    for seed in 1..=100 {
        let base = served(&run(&m, &calm, seed), "db");
        let dm = served(&run(&m, &s, seed), "db") - base;
        let dc = served(&run(&c, &s, seed), "db") - base;
        assert!(dm > 3.0 * dc, "seed {seed}: modulo {dm} vs ring {dc}");
        let stalled = run(&p, &ps, seed).completion.unwrap().p95_ms;
        let checked = run(&pc, &ps, seed);
        assert!(
            stalled > 10.0 * checked.completion.unwrap().p95_ms,
            "seed {seed}"
        );
        refused.push(checked.error_rate);
    }
    let n = refused.len() as f64;
    let mean = refused.iter().sum::<f64>() / n;
    let cv = (refused.iter().map(|x| (x - mean) * (x - mean)).sum::<f64>() / n).sqrt() / mean;
    println!(
        "schema_check refusals: mean {:.4}, CV {:.1}%",
        mean,
        cv * 100.0
    );
    // About 100 refusals a run: Poisson noise alone is ~10%.
    assert!(
        cv < 0.15,
        "refusal rate varies {:.1}% across seeds",
        cv * 100.0
    );
}

// --- Races on cache writes ---------------------------------------------------------------

/// client → app → Redis holds (`cache` check, then `cache:write`), on 10 contended keys.
fn holds(conditional: bool) -> (Design, Scenario) {
    let mut cache = node("holds", K::Cache, Flavour::Redis, &[("ttl_s", 600.0)]);
    if conditional {
        cache
            .props
            .insert("conditional_writes".into(), PropValue::Bool(true));
    }
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("app", K::App, Flavour::Go, &[("instances", 2.0)]),
            cache,
        ],
        vec![
            edge("client", "app", Protocol::Http),
            edge("app", "holds", Protocol::Query),
        ],
    );
    let mut hold = rtype("hold", 1.0, &["compute", "cache", "cache:write"]);
    hold.key_space = 1_000;
    hold.contended = Some(ka_core::scenario::Contended {
        keys: 10,
        share: 0.5,
    });
    (d, scenario(300.0, 20.0, vec![hold]))
}

#[test]
fn holds_written_to_a_cache_race_unless_the_write_is_conditional() {
    let (plain, s) = holds(false);
    let (nx, _) = holds(true);
    let raced = run(&plain, &s, 7).conflicts;
    assert!(raced > 0.0, "read-then-write holds double-book: {raced}");
    assert_eq!(run(&nx, &s, 7).conflicts, 0.0, "SET NX refuses the loser");
}

// --- GPU work (P4) -------------------------------------------------------------------------

/// One training job of 400 GPU-seconds in 40 tasks on a Batch card of the given flavour,
/// with 10 executors.
fn training(flavour: Flavour, gpu: bool) -> (Design, Scenario) {
    let d = design(
        vec![node(
            "trainer",
            K::Batch,
            flavour,
            &[("instances", 10.0), ("executors", 1.0)],
        )],
        vec![],
    );
    let mut t = rtype("train", 0.0, &[]);
    t.kind = ka_core::scenario::TypeKind::Job;
    t.job = Some(ka_core::scenario::JobSpec {
        work_units: 400.0,
        tasks: 40,
        skew: 0.0,
        starts: vec![0.0],
        gpu,
    });
    (d, scenario(0.0, 3000.0, vec![t]))
}

#[test]
fn gpu_work_on_a_cpu_cluster_takes_far_longer() {
    let time = |f, gpu| {
        let (d, s) = training(f, gpu);
        run(&d, &s, 5).jobs[0].completion_s.expect("finished")
    };
    let gpu_on_gpu = time(Flavour::SagemakerTraining, true);
    let gpu_on_cpu = time(Flavour::SparkEmr, true);
    let cpu_on_cpu = time(Flavour::SparkEmr, false);
    assert!(
        gpu_on_cpu > 20.0 * gpu_on_gpu,
        "{gpu_on_cpu} vs {gpu_on_gpu}"
    );
    // Without the flag nothing changes: a Spark job runs as before.
    assert!(
        (cpu_on_cpu - gpu_on_gpu).abs() < 0.5 * gpu_on_gpu,
        "{cpu_on_cpu} vs {gpu_on_gpu}"
    );
}
