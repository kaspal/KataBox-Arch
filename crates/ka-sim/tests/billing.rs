//! Billing (ADR 0006, M7b): reads and writes priced apart, per-lane prices, billing units,
//! DNS `query_ratio`, and the live cost equal to the judged cost once a run ends.

mod common;

use std::sync::Arc;

use common::*;
use ka_core::{ComponentKind as K, Flavour, Protocol, registry};
use ka_sim::{RunResult, SimOptions, compile, simulate};

const MONTH_S: f64 = 2_629_746.0;

fn run(d: &ka_core::Design, s: &ka_core::scenario::Scenario) -> RunResult {
    simulate(d, &registry(), s, 42, &SimOptions::default()).expect("the design runs")
}

fn cost(r: &RunResult, id: &str) -> f64 {
    r.nodes
        .iter()
        .find(|n| n.id == id)
        .expect("node")
        .cost_month
}

fn per_month(per_million: f64, count: f64, secs: f64) -> f64 {
    per_million * count / secs * MONTH_S / 1e6
}

/// A finished live run shows what the judge bills: the drain after the test isn't traffic.
#[test]
fn the_live_cost_at_the_end_equals_the_judged_cost() {
    for (d, s) in [golden_a(), golden_b(6_000.0), golden_c(), golden_d()] {
        let c = Arc::new(compile(&d, &registry(), &s, &SimOptions::default()).unwrap());
        let mut e = ka_sim::Engine::new(c, 5);
        let mut t = 0;
        while !e.finished() {
            t += 33_333;
            e.advance_to(t);
        }
        assert!(e.now_us() > e.duration_us(), "the run drained");
        let live = e.snapshot().cost_month;
        let judged = e.result().cost_month;
        assert!(
            (live - judged).abs() <= 0.02,
            "live ${live} vs judged ${judged}"
        );
    }
}

#[test]
fn dynamodb_bills_write_units_and_kafka_bills_brokers() {
    // golden c: every event is a write to DynamoDB through Kafka.
    let (d, s) = golden_c();
    let r = run(&d, &s);
    let store = r.nodes.iter().find(|n| n.id == "store").unwrap();
    let want = per_month(0.625, store.served, s.duration_s);
    assert!(
        (store.cost_month - want).abs() < 0.02,
        "{} vs {want}",
        store.cost_month
    );
    // MSK: one broker, partitions free, no per-request fee.
    assert_eq!(cost(&r, "stream"), 153.0);
}

#[test]
fn dns_bills_only_the_query_ratio() {
    let mk = |ratio: Option<f64>| {
        let mut dns = node("dns", K::Dns, Flavour::Route53, &[]);
        if let Some(q) = ratio {
            dns.props
                .insert("query_ratio".into(), ka_core::PropValue::Number(q));
        }
        design(
            vec![
                node("client", K::Client, Flavour::Web, &[]),
                dns,
                node("app", K::App, Flavour::Go, &[]),
            ],
            vec![
                edge("client", "dns", Protocol::Http),
                edge("dns", "app", Protocol::Http),
            ],
        )
    };
    let s = scenario(500.0, 20.0, vec![rtype("page", 1.0, &["edge", "compute"])]);
    let r = run(&mk(None), &s);
    let served = r.nodes.iter().find(|n| n.id == "dns").unwrap().served;
    let want = per_month(0.4, served, s.duration_s) * 0.01;
    assert!(
        (cost(&r, "dns") - want).abs() < 0.02,
        "{} vs {want}",
        cost(&r, "dns")
    );
    let all = run(&mk(Some(1.0)), &s);
    assert!((cost(&all, "dns") - want * 100.0).abs() < 1.0);
}

#[test]
fn per_lane_prices_follow_partitions() {
    let mk = |flavour: Flavour, partitions: f64| {
        design(
            vec![
                node("client", K::Client, Flavour::Web, &[]),
                node("app", K::App, Flavour::Go, &[]),
                node("db", K::Nosql, flavour, &[("partitions", partitions)]),
            ],
            vec![
                edge("client", "app", Protocol::Http),
                edge("app", "db", Protocol::Query),
            ],
        )
    };
    let s = scenario(
        200.0,
        10.0,
        vec![rtype("read", 1.0, &["compute", "datastore"])],
    );
    assert_eq!(cost(&run(&mk(Flavour::Cassandra, 4.0), &s), "db"), 1000.0);
    assert_eq!(cost(&run(&mk(Flavour::Cassandra, 16.0), &s), "db"), 4000.0);
    assert_eq!(cost(&run(&mk(Flavour::Mongodb, 2.0), &s), "db"), 788.0);
    // DynamoDB on demand: no partition fee, only read units.
    let r = run(&mk(Flavour::Dynamodb, 16.0), &s);
    let served = r.nodes.iter().find(|n| n.id == "db").unwrap().served;
    let want = per_month(0.125, served, s.duration_s);
    assert!((cost(&r, "db") - want).abs() < 0.02);
}

#[test]
fn s4_a_client_s_direct_put_to_object_storage_is_billed_as_a_write() {
    // A presigned upload: the client PUTs straight into S3 ($5.00 per million PUTs).
    let d = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("bucket", K::Object, Flavour::S3, &[]),
        ],
        vec![edge("client", "bucket", Protocol::Http)],
    );
    let s = scenario(
        100.0,
        20.0,
        vec![rtype("upload", 1.0, &["datastore:write:object"])],
    );
    let r = run(&d, &s);
    let puts = r.nodes.iter().find(|n| n.id == "bucket").unwrap().served;
    let want = per_month(5.0, puts, 20.0);
    let got = cost(&r, "bucket");
    assert!((got - want).abs() / want < 0.05, "{got} vs {want}");
}

#[test]
fn s4_a_temporal_scheduler_bills_each_run_it_starts() {
    use ka_core::scenario::{Measure, Source};
    // Temporal Cloud: $50 per million actions. A cron card's price doesn't follow its runs.
    let site = |flavour| {
        design(
            vec![
                node("sched", K::Scheduler, flavour, &[]),
                node("queue", K::Queue, Flavour::Sqs, &[]),
                node("worker", K::Worker, Flavour::Sidekiq, &[]),
            ],
            vec![
                edge("sched", "queue", Protocol::Publish),
                edge("queue", "worker", Protocol::Consume),
            ],
        )
    };
    let mut job = rtype("job", 1.0, &["broker", "worker"]);
    job.source = Source::Scheduler;
    job.measure = Measure::Completion;
    let s = scenario(100.0, 20.0, vec![job]);
    let temporal = run(&site(Flavour::Temporal), &s);
    let want = per_month(50.0, temporal.requests, 20.0);
    let got = cost(&temporal, "sched");
    assert!((got - want).abs() / want < 0.05, "{got} vs {want}");
    let mut busy = s.clone();
    busy.peak_rps = 200.0;
    assert_eq!(
        cost(&run(&site(Flavour::Cron), &s), "sched"),
        cost(&run(&site(Flavour::Cron), &busy), "sched"),
        "a cron card isn't billed per run"
    );
}

#[test]
fn s4_sql_concurrency_above_the_default_is_billed_like_a_bigger_machine() {
    let (d, s) = golden_a();
    let base = cost(&run(&d, &s), "db");
    let mut big = d.clone();
    big.nodes[2] = node("db", K::Sql, Flavour::Postgresql, &[("concurrency", 300.0)]);
    let mut small = d.clone();
    small.nodes[2] = node("db", K::Sql, Flavour::Postgresql, &[("concurrency", 50.0)]);
    let (b, sm) = (cost(&run(&big, &s), "db"), cost(&run(&small, &s), "db"));
    assert!(
        (b - 3.0 * base).abs() / base < 0.02,
        "300 of 100 slots: {b} vs 3 × {base}"
    );
    assert!(
        (sm - base).abs() < 1e-9,
        "fewer slots cost the same: {sm} vs {base}"
    );
}

#[test]
fn s4_bytes_sent_to_clients_are_billed_at_the_edge_and_from_a_public_bucket() {
    // 1 MB objects, 100 a second for 20 s.
    let mut get = rtype("get", 1.0, &["edge?", "datastore:object"]);
    get.cacheable = true;
    get.value_kb = 1024.0;
    get.key_space = 10;
    let s = scenario(100.0, 20.0, vec![get]);
    let gb_month = |r: &RunResult| r.requests / 20.0 * MONTH_S / 1024.0;
    let behind_cdn = |flavour| {
        design(
            vec![
                node("client", K::Client, Flavour::Web, &[]),
                node("cdn", K::Cdn, flavour, &[]),
                node("bucket", K::Object, Flavour::S3, &[]),
            ],
            vec![
                edge("client", "cdn", Protocol::Http),
                edge("cdn", "bucket", Protocol::Http),
            ],
        )
    };
    let cf = run(&behind_cdn(Flavour::Cloudfront), &s);
    let requests = per_month(1.0, cf.requests, 20.0);
    let want = requests + 0.085 * gb_month(&cf);
    assert!(
        (cost(&cf, "cdn") - want).abs() / want < 0.02,
        "{} vs {want}",
        cost(&cf, "cdn")
    );
    let flare = run(&behind_cdn(Flavour::CloudflareCdn), &s);
    assert!(
        (cost(&flare, "cdn") - requests).abs() / requests < 0.02,
        "no metered bandwidth"
    );
    // Straight from the bucket: S3's egress.
    let direct = design(
        vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("bucket", K::Object, Flavour::S3, &[]),
        ],
        vec![edge("client", "bucket", Protocol::Http)],
    );
    let r = run(&direct, &s);
    let want = per_month(0.4, r.requests, 20.0) + 0.09 * gb_month(&r);
    assert!(
        (cost(&r, "bucket") - want).abs() / want < 0.02,
        "{} vs {want}",
        cost(&r, "bucket")
    );
    // Served by the design's own servers, behind a load balancer: transfer from servers isn't
    // billed (ADR 0025, S4 "not covered"), so neither card pays for the bytes.
    let (mut d, mut s2) = golden_a();
    d.nodes.insert(1, node("lb", K::Lb, Flavour::AwsAlb, &[]));
    d.edges[0] = edge("client", "lb", Protocol::Http);
    d.edges.push(edge("lb", "app", Protocol::Http));
    for t in &mut s2.request_types {
        t.value_kb = 1024.0;
        t.route.insert(0, "edge?".into());
    }
    let r = run(&d, &s2);
    assert!((cost(&r, "lb") - 25.0).abs() < 1e-6, "{}", cost(&r, "lb"));
    assert!(
        (cost(&r, "app") - 140.0).abs() < 1e-6,
        "{}",
        cost(&r, "app")
    );
}

#[test]
fn s6_a_worker_that_batches_its_archive_writes_pays_one_put_per_batch_and_waits_for_it() {
    use ka_core::scenario::Measure;
    // app → queue → worker → S3: each result is a PUT ($5.00 per million), unless the worker
    // groups 100 results into one object, flushed within a second.
    let site = |batch: f64| {
        design(
            vec![
                node("client", K::Client, Flavour::Web, &[]),
                node("app", K::App, Flavour::Go, &[]),
                node("queue", K::Queue, Flavour::Sqs, &[]),
                node(
                    "worker",
                    K::Worker,
                    Flavour::Celery,
                    &[
                        ("batch_items", batch),
                        ("batch_wait_ms", 1000.0),
                        ("concurrency", 256.0),
                    ],
                ),
                node("s3", K::Object, Flavour::S3, &[]),
            ],
            vec![
                edge("client", "app", Protocol::Http),
                edge("app", "queue", Protocol::Publish),
                edge("queue", "worker", Protocol::Consume),
                edge("worker", "s3", Protocol::Query),
            ],
        )
    };
    let mut log = rtype(
        "log",
        1.0,
        &["compute", "broker", "worker", "datastore:write:object"],
    );
    log.measure = Measure::Completion;
    let s = scenario(200.0, 30.0, vec![log]);
    let (one, many) = (run(&site(1.0), &s), run(&site(100.0), &s));
    let want = per_month(5.0, one.requests, 30.0);
    assert!(
        (cost(&one, "s3") - want).abs() / want < 0.05,
        "{} vs {want}",
        cost(&one, "s3")
    );
    assert!(
        (cost(&many, "s3") - want / 100.0).abs() / want < 0.01,
        "a hundredth of the PUTs: {} vs {}",
        cost(&many, "s3"),
        want / 100.0
    );
    // The price of a batch: each result waits up to a second for it (about half on average).
    let (a, b) = (
        one.completion.expect("measured").p50_ms,
        many.completion.expect("measured").p50_ms,
    );
    assert!(b - a > 350.0 && b - a < 650.0, "{a} → {b}");
}
