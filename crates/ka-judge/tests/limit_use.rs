//! S7 (0.5.0): `limit_use`, the share of each limit a run used (`ka-pack seeds` worst-%).

use ka_core::scenario::PassCriteria;
use ka_sim::RunResult;

fn run(p95: f64, error_rate: f64, availability: f64, stale: f64, lost: f64) -> RunResult {
    serde_json::from_value(serde_json::json!({
        "seed": 1, "duration_s": 10.0, "sample_factor": 1.0,
        "requests": 0.0, "ok": 0.0, "errors": 0.0, "shed": 0.0, "error_rate": error_rate,
        "availability": availability, "throughput_rps": 0.0,
        "latency": { "p50_ms": 0.0, "p95_ms": p95, "p99_ms": 0.0 },
        "response": { "p50_ms": 0.0, "p95_ms": 0.0, "p99_ms": 0.0 },
        "completion": null, "lost": lost, "dead_lettered": 0.0, "retried": 0.0,
        "stale_reads": 0.0, "stale_rate": stale, "cost_month": 0.0,
        "per_type": [], "nodes": [], "series": []
    }))
    .expect("a run result")
}

fn used(r: &RunResult, l: &PassCriteria, kind: &str) -> f64 {
    ka_judge::limit_use(r, l)
        .into_iter()
        .find(|u| u.kind == kind)
        .unwrap_or_else(|| panic!("{kind} reported"))
        .used
}

#[test]
fn s7_every_limit_kind_reads_as_a_share_of_its_limit() {
    let limits = PassCriteria {
        p95_ms: Some(200.0),
        error_rate: Some(0.01),
        availability: Some(0.99),
        stale_rate: Some(0.02),
        ..PassCriteria::default()
    };
    let r = run(150.0, 0.005, 0.995, 0.01, 0.0);
    assert!((used(&r, &limits, "p95") - 0.75).abs() < 1e-9);
    assert!((used(&r, &limits, "errors") - 0.5).abs() < 1e-9);
    // A floor reads the shortfall: 0.5% missing of the 1% allowed.
    assert!((used(&r, &limits, "availability") - 0.5).abs() < 1e-9);
    // Stale reads were only p95 and errors before S7.
    assert!((used(&r, &limits, "stale") - 0.5).abs() < 1e-9);
    // A zero limit: met reads 0, broken reads infinity.
    assert_eq!(used(&r, &limits, "lost"), 0.0);
    assert!(used(&run(150.0, 0.0, 1.0, 0.0, 3.0), &limits, "lost").is_infinite());
    // Unset limits aren't reported.
    assert!(
        ka_judge::limit_use(&r, &limits)
            .iter()
            .all(|u| u.kind != "connected" && u.kind != "job_deadline")
    );
}
