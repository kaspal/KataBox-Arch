//! Request sequence view (F2, ADR 0028): for a design and a run, each request type's path as a
//! sequence of hops, with each hop's mean network latency and the mean time at the card it
//! reaches (queue and service).
//!
//! The run is the same one the editor plays (the test's judged seed and options, or the
//! Sandbox's fixed seed), replayed headless with hop recording on. Recording never changes the
//! run, so the numbers belong to the last run of that test. Hidden tests are allowed as in live
//! runs (lessons play them): the view shows paths and mean times, never a test's chaos.

use std::sync::Arc;

use ka_core::Design;
use ka_sim::{Engine, SimOptions, compile};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppErrorCode};
use crate::runs::{SANDBOX_SEED, sim_error};
use crate::sandbox::{SandboxPreset, sandbox_scenario};
use crate::{App, Result};

/// Which run to trace.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case", tag = "type")]
pub enum SequenceSource {
    /// The Sandbox design under a preset.
    Sandbox {
        design: Design,
        preset: SandboxPreset,
    },
    /// A design under the traffic a lesson measured it with (`caching/full`).
    Lesson { design: Design, run: String },
    /// A design under one of a problem's tests.
    Test {
        design: Design,
        problem_id: String,
        test_id: String,
    },
}

/// One hop of a request type's sample path.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SequenceHop {
    /// Design node ids.
    pub from: String,
    pub to: String,
    /// Publish, consume, or work after the answer left (no one waits on it).
    pub is_async: bool,
    /// Mean network latency of the hop over the whole run, in ms.
    pub net_ms: f64,
    /// Mean time from arriving at `to` to the end of its service (queue and service), in ms;
    /// `None` when no request of the type was served there (a cache hit or a drop ends it).
    pub at_ms: Option<f64>,
}

/// A request type's sample path: the hops of its first request that succeeded.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SequenceType {
    /// The request type id (its names come with the brief or the sandbox preset).
    pub id: String,
    /// Empty when no request of the type succeeded in the run.
    pub hops: Vec<SequenceHop>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct RequestSequence {
    pub types: Vec<SequenceType>,
}

impl App {
    /// Each request type's sample path in the run `source` names, with per-hop latency.
    pub async fn request_sequence(&self, source: SequenceSource) -> Result<RequestSequence> {
        let (design, scenario, seed, opts) = match source {
            SequenceSource::Sandbox { design, preset } => {
                let s = sandbox_scenario(&design, &self.registry, preset).map_err(sim_error)?;
                (design, s, SANDBOX_SEED, SimOptions::default())
            }
            SequenceSource::Lesson { design, run } => {
                let t = self.lesson_traffic(&run).await?;
                (design, t.scenario, t.seed, SimOptions::default())
            }
            SequenceSource::Test {
                design,
                problem_id,
                test_id,
            } => {
                let def = self.problem_def(&problem_id).await?;
                let test = def.test(&test_id).ok_or_else(|| {
                    AppError::new(AppErrorCode::NotFound, format!("test {test_id}"))
                })?;
                let s = def.scenario(test);
                let seed = ka_judge::test_seed(&def.id, &test.id);
                (design, s, seed, ka_judge::options_for(&def, test))
            }
        };
        if let Some(first) = self.validate(&design).first() {
            return Err(AppError::new(
                AppErrorCode::InvalidDesign,
                format!("{first:?}"),
            ));
        }
        let registry = self.registry.clone();
        tokio::task::spawn_blocking(move || {
            let compiled =
                Arc::new(compile(&design, &registry, &scenario, &opts).map_err(sim_error)?);
            let mut engine = Engine::new(Arc::clone(&compiled), seed);
            engine.set_hops(true);
            engine.run();
            Ok(sequence_of(
                &compiled,
                engine.hops().expect("hops recorded"),
            ))
        })
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
    }
}

/// The view's data from what the engine recorded.
pub fn sequence_of(c: &ka_sim::Compiled, hops: &ka_sim::Hops) -> RequestSequence {
    let name = |i: u32| c.nodes[i as usize].id.clone();
    let types = c
        .types
        .iter()
        .enumerate()
        .map(|(ty, t)| {
            let path = hops.paths.get(ty).and_then(|p| p.as_ref());
            let hops = path
                .map(|p| {
                    p.iter()
                        .map(|h| {
                            let st = hops
                                .stats
                                .get(&(ty as u16, h.from, h.to))
                                .copied()
                                .unwrap_or_default();
                            SequenceHop {
                                from: name(h.from),
                                to: name(h.to),
                                is_async: h.is_async,
                                net_ms: round3(ms(st.net_us, st.sent)),
                                at_ms: (st.served > 0.0).then(|| round3(ms(st.at_us, st.served))),
                            }
                        })
                        .collect()
                })
                .unwrap_or_default();
            SequenceType {
                id: t.def.id.clone(),
                hops,
            }
        })
        .collect();
    RequestSequence { types }
}

fn ms(sum_us: f64, n: f64) -> f64 {
    if n > 0.0 { sum_us / n / 1000.0 } else { 0.0 }
}

fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}
