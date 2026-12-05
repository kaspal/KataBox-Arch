//! Stale reads (plan M1.7, ADR 0006): replicas behind their primary, and cache-aside copies
//! older than the last write.

mod common;

use common::*;
use ka_core::scenario::KeySkew;
use ka_core::{ComponentKind as K, Flavour, Protocol, registry};
use ka_sim::{RunResult, SimOptions, simulate};

fn run(d: &ka_core::Design, s: &ka_core::scenario::Scenario) -> RunResult {
    simulate(d, &registry(), s, 1, &SimOptions::default()).expect("the design runs")
}

/// Reads and writes over the same 1,000 hot keys.
fn mix(read: &[&str], write: &[&str]) -> Vec<ka_core::scenario::RequestType> {
    let mut r = rtype("read", 0.8, read);
    let mut w = rtype("write", 0.2, write);
    for t in [&mut r, &mut w] {
        t.key_space = 1_000;
        t.key_skew = Some(KeySkew { zipf: 1.1 });
    }
    vec![r, w]
}

fn replicated(lag_ms: f64) -> ka_core::Design {
    design(
        vec![
            node("client", K::Client, Flavour::Web, &[("rps", 2_000.0)]),
            node("app", K::App, Flavour::Go, &[("instances", 2.0)]),
            node(
                "db",
                K::Sql,
                Flavour::Postgresql,
                &[("replication_lag_ms", lag_ms)],
            ),
            node(
                "db-replica",
                K::Sql,
                Flavour::Postgresql,
                &[("replication_lag_ms", lag_ms)],
            ),
        ],
        vec![
            edge("client", "app", Protocol::Http),
            edge("app", "db", Protocol::Query),
            edge("db", "db-replica", Protocol::Replicate),
        ],
    )
}

#[test]
fn replica_reads_are_stale_while_the_replica_lags() {
    let s = scenario(
        0.0,
        20.0,
        mix(&["compute", "datastore"], &["compute", "datastore:write"]),
    );
    let lagging = run(&replicated(500.0), &s);
    let tight = run(&replicated(1.0), &s);
    assert!(lagging.stale_rate > 0.05, "{}", lagging.stale_rate);
    assert!(
        tight.stale_rate < lagging.stale_rate / 10.0,
        "{}",
        tight.stale_rate
    );
}

#[test]
fn cache_aside_serves_stale_copies_and_write_through_mostly_does_not() {
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[("rps", 2_000.0)]),
            node("app", K::App, Flavour::Go, &[("instances", 2.0)]),
            node("cache", K::Cache, Flavour::Redis, &[("ttl_s", 300.0)]),
            node("db", K::Sql, Flavour::Postgresql, &[]),
        ],
        vec![
            edge("client", "app", Protocol::Http),
            edge("app", "cache", Protocol::Query),
            edge("app", "db", Protocol::Query),
        ],
    );
    let read = ["compute", "cache?", "datastore"];
    let aside = run(
        &d,
        &scenario(0.0, 20.0, mix(&read, &["compute", "datastore:write"])),
    );
    let through = run(
        &d,
        &scenario(
            0.0,
            20.0,
            mix(&read, &["compute", "datastore:write", "cache:write"]),
        ),
    );
    // Hot keys are written every few seconds and cached for five minutes: without
    // invalidation, most hits after the first write are stale.
    assert!(aside.stale_rate > 0.2, "{}", aside.stale_rate);
    assert!(
        through.stale_rate < aside.stale_rate / 5.0,
        "{}",
        through.stale_rate
    );
}

#[test]
fn a_single_database_never_serves_stale_reads() {
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[("rps", 1_000.0)]),
            node("app", K::App, Flavour::Go, &[]),
            node("db", K::Sql, Flavour::Postgresql, &[]),
        ],
        vec![
            edge("client", "app", Protocol::Http),
            edge("app", "db", Protocol::Query),
        ],
    );
    let r = run(
        &d,
        &scenario(
            0.0,
            10.0,
            mix(&["compute", "datastore"], &["compute", "datastore:write"]),
        ),
    );
    assert_eq!(r.stale_reads, 0.0);
}

// --- S3 (0.5.0): CDN fills and stale edge copies ------------------------------------------

fn edge_site(guard: bool, origin_ms: f64) -> ka_core::Design {
    let mut cdn = node("cdn", K::Cdn, Flavour::Cloudfront, &[]);
    cdn.props
        .insert("stampede_guard".into(), ka_core::PropValue::Bool(guard));
    design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            cdn,
            node("app", K::App, Flavour::Go, &[("instances", 4.0)]),
            node(
                "db",
                K::Sql,
                Flavour::Postgresql,
                &[("service_ms", origin_ms)],
            ),
        ],
        vec![
            edge("client", "cdn", Protocol::Http),
            edge("client", "app", Protocol::Http),
            edge("cdn", "app", Protocol::Http),
            edge("app", "db", Protocol::Query),
        ],
    )
}

fn page(key_space: u64) -> ka_core::scenario::RequestType {
    let mut t = rtype("page", 1.0, &["edge", "compute", "datastore"]);
    t.cacheable = true;
    t.key_space = key_space;
    t
}

#[test]
fn s3_a_cdn_fills_when_the_origin_answers_and_coalesces_only_with_a_guard() {
    // One object, a cold edge and a 200 ms origin: every request in the first ~200 ms
    // misses and goes to the origin, because the edge has nothing until the first answer
    // comes back. With `stampede_guard` they wait for that one answer instead.
    let mut s = scenario(1_000.0, 5.0, vec![page(1)]);
    s.cold_caches = true;
    let herd = run(&edge_site(false, 200.0), &s);
    let guarded = run(&edge_site(true, 200.0), &s);
    let origin = |r: &RunResult| r.nodes.iter().find(|n| n.id == "db").unwrap().served;
    assert!(
        origin(&herd) > 50.0,
        "the herd reaches the origin: {}",
        origin(&herd)
    );
    assert!(
        origin(&guarded) < 5.0,
        "one miss goes through: {}",
        origin(&guarded)
    );
    assert_eq!(herd.errors, 0.0);
    assert_eq!(guarded.errors, 0.0);
}

#[test]
fn s3_cdn_hits_on_a_written_key_are_stale_reads() {
    // Pages cached for an hour while their rows are edited: the edge serves the old copy.
    let mut edit = rtype("edit", 0.1, &["compute", "datastore:write"]);
    edit.key_space = 100;
    let mut read = page(100);
    read.share = 0.9;
    let r = run(
        &edge_site(false, 2.0),
        &scenario(1_000.0, 20.0, vec![read.clone(), edit.clone()]),
    );
    assert!(r.stale_rate > 0.2, "{}", r.stale_rate);
    // Immutable objects (a published tarball) share key numbers with the writes but never
    // change: their copies are never stale.
    read.immutable = true;
    let r = run(
        &edge_site(false, 2.0),
        &scenario(1_000.0, 20.0, vec![read, edit]),
    );
    assert_eq!(r.stale_rate, 0.0);
}

#[test]
fn s3_bounded_staleness_counts_only_writes_older_than_the_bound() {
    // Edge copies kept at most 5 s, on keys written about once a second: almost every hit
    // misses a write, but none misses one older than 5 s.
    let mut d = edge_site(false, 2.0);
    d.nodes[1]
        .props
        .insert("ttl_s".into(), ka_core::PropValue::Number(5.0));
    let mut edit = rtype("edit", 0.1, &["compute", "datastore:write"]);
    edit.key_space = 100;
    let mut read = page(100);
    read.share = 0.9;
    let mut s = scenario(1_000.0, 30.0, vec![read, edit]);
    let strict = run(&d, &s);
    s.stale_after_s = 5.0;
    let bounded = run(&d, &s);
    assert!(strict.stale_rate > 0.3, "{}", strict.stale_rate);
    assert_eq!(bounded.stale_rate, 0.0);
    // A bound shorter than the copies' age counts some of them again.
    s.stale_after_s = 2.0;
    let tight = run(&d, &s);
    assert!(
        tight.stale_rate > 0.05 && tight.stale_rate < strict.stale_rate,
        "{} vs {}",
        tight.stale_rate,
        strict.stale_rate
    );
}
