//! One JSON job per line in, one JSON answer per line out, in the same order.
//!
//! A job is `{ design, preset }` (the Sandbox's traffic: 90% reads, 10% writes, at the
//! clients' own rate) or `{ design, scenario, key }` (any traffic and trouble; `key` names the
//! seed as Arch's judge does). `limit` asks how much traffic the design holds instead; `hops`
//! adds how long each step of a request took, and the way of the first one that succeeded.

use std::io::{BufRead, Write};
use std::sync::Arc;

use ka_core::scenario::Scenario;
use ka_sim::sandbox::{SANDBOX_SEED, SandboxPreset, sandbox_scenario};
use ka_sim::{Engine, Limits, SimOptions, compile, find_limit, simulate};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Job {
    design: Value,
    #[serde(default)]
    preset: Option<SandboxPreset>,
    #[serde(default)]
    scenario: Option<Scenario>,
    #[serde(default)]
    key: Option<String>,
    /// Requests a second above which the run is sampled; 0 for never.
    #[serde(default)]
    sample_cap: Option<f64>,
    #[serde(default)]
    limit: Option<Limit>,
    #[serde(default)]
    hops: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Limit {
    p95_ms: f64,
    error_rate: f64,
}

fn run(line: &str) -> Result<Value, String> {
    let job: Job = serde_json::from_str(line).map_err(|e| e.to_string())?;
    let registry = ka_core::registry();
    let design = ka_core::kbarch::parse(job.design.to_string().as_bytes(), &registry)
        .map_err(|e| e.message)?;
    let scenario = match (job.scenario, job.preset) {
        (Some(s), None) => s,
        (None, Some(p)) => sandbox_scenario(&design, &registry, p).map_err(|e| e.to_string())?,
        _ => return Err("a job needs either a preset or a scenario".into()),
    };
    let seed = job
        .key
        .map_or(SANDBOX_SEED, |k| ka_core::rng::fnv64(k.as_bytes()));
    if let Some(l) = job.limit {
        let limits = Limits {
            p95_ms: l.p95_ms,
            error_rate: l.error_rate,
        };
        let r = find_limit(&design, &registry, &scenario, seed, limits).map_err(|e| e.to_string())?;
        return serde_json::to_value(r).map_err(|e| e.to_string());
    }
    let opts = match job.sample_cap {
        None => SimOptions::default(),
        Some(0.0) => SimOptions {
            sample_cap: f64::INFINITY,
        },
        Some(c) => SimOptions { sample_cap: c },
    };
    if job.hops {
        return with_hops(&design, &registry, &scenario, seed, &opts);
    }
    let r = simulate(&design, &registry, &scenario, seed, &opts).map_err(|e| e.to_string())?;
    serde_json::to_value(r).map_err(|e| e.to_string())
}

/// The same run with the engine's hop recording on, which never changes the run.
fn with_hops(
    design: &ka_core::Design,
    registry: &ka_core::Registry,
    scenario: &Scenario,
    seed: u64,
    opts: &SimOptions,
) -> Result<Value, String> {
    let compiled =
        Arc::new(compile(design, registry, scenario, opts).map_err(|e| e.to_string())?);
    let mut engine = Engine::new(Arc::clone(&compiled), seed);
    engine.set_hops(true);
    engine.run();
    let name = |i: u32| compiled.nodes.get(i as usize).map(|n| n.id.clone());
    let ms = |sum: f64, n: f64| if n > 0.0 { sum / n / 1000.0 } else { 0.0 };
    let hops = engine.hops().ok_or("no hops")?;
    let stats: Vec<Value> = hops
        .stats
        .iter()
        .map(|(&(ty, a, b), s)| {
            json!({
                "type": compiled.types[ty as usize].def.id, "from": name(a), "to": name(b),
                "sent": s.sent, "net_ms": ms(s.net_us, s.sent),
                "served": s.served, "at_ms": ms(s.at_us, s.served),
            })
        })
        .collect();
    let paths: serde_json::Map<String, Value> = compiled
        .types
        .iter()
        .zip(&hops.paths)
        .filter_map(|(t, p)| {
            let steps: Vec<Value> = p
                .as_ref()?
                .iter()
                .map(|h| json!([name(h.from), name(h.to), h.is_async]))
                .collect();
            Some((t.def.id.clone(), Value::from(steps)))
        })
        .collect();
    let mut out = serde_json::to_value(engine.result()).map_err(|e| e.to_string())?;
    out["hops"] = json!({ "stats": stats, "paths": paths });
    Ok(out)
}

fn main() {
    let mut out = std::io::stdout().lock();
    if std::env::args().nth(1).as_deref() == Some("registry") {
        let _ = writeln!(out, "{}", json!(ka_core::registry()));
        return;
    }
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { return };
        let answer = match run(&line) {
            Ok(result) => json!({ "result": result }),
            Err(error) => json!({ "error": error }),
        };
        if writeln!(out, "{answer}").and_then(|()| out.flush()).is_err() {
            return;
        }
    }
}
