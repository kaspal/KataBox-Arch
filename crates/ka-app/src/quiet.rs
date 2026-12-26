//! The quiet check ("what breaks first", ADR 0039): while a design is edited, the app runs it
//! once on normal traffic, in the background, and says how busy each part is. In the Sandbox it
//! adds one tip at a time: a plain fact with its number, and a change that answers it. On a
//! problem it only says the fact; a fix would give the answer away.
//!
//! The rules are pure: a design and what a run measured go in, a tip comes out. Nothing here
//! touches a live run, attempts, scores or the daily clock.

use std::collections::BTreeMap;
use std::sync::Arc;

use ka_core::problem::ProblemDef;
use ka_core::scenario::{ChaosEvent, Scenario, Selector};
use ka_core::{ComponentKind as K, Design, Edge, Node, Point, PropValue, Protocol as P, Registry};
use ka_sim::sandbox::{SANDBOX_SEED, SandboxPreset, sandbox_scenario};
use ka_sim::{Compiled, DRAIN_US, Engine, HopStat, RunResult, SimError, SimOptions, compile};
use serde::Serialize;

/// A part is over its limit from here on: the same line the canvas draws in red.
pub const OVER_LIMIT: f64 = 0.85;
/// A data store this busy is worth a cache, when what it answers repeats.
pub const BUSY_STORE: f64 = 0.5;
/// A call the user waits for is slow from here on, in ms.
pub const SLOW_MS: f64 = 400.0;
/// Losing a part "stops the design" when at least this share of the requests fails.
pub const STOPS: f64 = 0.5;
/// How long the check runs, in simulated seconds: long enough for a cache to fill.
const CHECK_S: f64 = 30.0;
/// When the part under suspicion is taken away, and for how long the design is watched then.
const LOSS_AT_S: f64 = 10.0;
const LOSS_S: f64 = 20.0;
/// A card's size on the canvas, and the grid new cards land on.
const CARD: (f64, f64) = (208.0, 64.0);
const GRID: f64 = 8.0;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct QuietLoad {
    pub id: String,
    /// Busy share of the run, in percent.
    pub util: u8,
    /// It turned requests away, or was as good as always busy.
    pub overloaded: bool,
}

/// What the check noticed. Every variant carries the number it rests on.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "rule", rename_all = "snake_case")]
pub enum QuietFact {
    /// A part above its limit.
    OverLimit { part: String, util: u8 },
    /// A slow job is done while the user waits: a synchronous call that takes `ms`.
    SlowJob { part: String, ms: f64 },
    /// A busy data store answers reads that repeat, and there is no cache.
    NoCache {
        part: String,
        util: u8,
        reads_pct: u8,
    },
    /// Without this one part, `failed_pct` of the requests fail.
    SingleCopy { part: String, failed_pct: u8 },
}

/// The change behind a tip's button. The words are the UI's; the change itself is the whole
/// design after it, so applying it is one step to undo.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum QuietFixKind {
    AddCopies,
    AddCache,
    AddQueue,
    AddReplica,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct QuietFix {
    pub kind: QuietFixKind,
    pub design: Design,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct QuietTip {
    pub fact: QuietFact,
    pub fix: Option<QuietFix>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct QuietCheck {
    pub loads: Vec<QuietLoad>,
    pub cost_month: f64,
    /// The busiest part: the plain fact a problem shows.
    pub busiest: Option<QuietLoad>,
    /// The Sandbox's one tip.
    pub tip: Option<QuietTip>,
}

fn percent(share: f64) -> u8 {
    (share * 100.0).round().clamp(0.0, 100.0) as u8
}

/// A stopped check: the design changed while it ran.
struct Stopped;

/// Run to the end in steps of one simulated second, so a check nobody needs any more ends soon.
fn run(mut engine: Engine, stop: &dyn Fn() -> bool) -> Result<Engine, Stopped> {
    let end = engine.duration_us() + DRAIN_US;
    let mut at = 0;
    while at < end {
        if stop() {
            return Err(Stopped);
        }
        at = (at + 1_000_000).min(end);
        engine.advance_to(at);
    }
    Ok(engine)
}

fn loads(r: &RunResult) -> Vec<QuietLoad> {
    r.nodes
        .iter()
        .filter(|n| n.kind != K::Client)
        .map(|n| QuietLoad {
            id: n.id.clone(),
            util: percent(n.utilisation),
            overloaded: n.utilisation >= 0.95 || n.drops > 0.0,
        })
        .collect()
}

fn busiest(loads: &[QuietLoad]) -> Option<QuietLoad> {
    loads
        .iter()
        .max_by(|a, b| a.util.cmp(&b.util).then(b.id.cmp(&a.id)))
        .filter(|l| l.util > 0)
        .cloned()
}

/// Check `design` once. `None`: nothing to say yet (no path from a client, or `stop` asked to end
/// it). With a problem, the traffic is its first visible test without an incident, and there is
/// no tip.
pub fn check(
    design: &Design,
    registry: &Registry,
    problem: Option<&ProblemDef>,
    stop: &dyn Fn() -> bool,
) -> Option<QuietCheck> {
    if !ka_core::validate(design, registry).is_empty() {
        return None;
    }
    let (scenario, seed, opts) = match problem {
        Some(def) => {
            let visible = || def.tests.iter().filter(|t| !t.hidden);
            let calm = visible().find(|t| def.scenario(t).chaos.is_empty());
            let test = calm.or_else(|| visible().next())?;
            (
                def.scenario(test),
                ka_judge::test_seed(&def.id, &test.id),
                ka_judge::options(def),
            )
        }
        None => {
            let mut s = sandbox_scenario(design, registry, SandboxPreset::Normal).ok()?;
            s.duration_s = CHECK_S;
            (s, SANDBOX_SEED, SimOptions::default())
        }
    };
    let compiled = Arc::new(compile(design, registry, &scenario, &opts).ok()?);
    let mut engine = Engine::new(compiled, seed);
    engine.set_hops(problem.is_none());
    let engine = run(engine, stop).ok()?;
    let result = engine.result();
    let loads = loads(&result);
    let tip = match problem {
        Some(_) => None,
        None => {
            let m = Measured {
                design,
                registry,
                scenario: &scenario,
                calls: calls(&engine, design),
                result: &result,
            };
            match m.tip(stop) {
                Ok(t) => t,
                Err(Stopped) => return None,
            }
        }
    };
    Some(QuietCheck {
        busiest: busiest(&loads),
        cost_month: result.cost_month,
        loads,
        tip,
    })
}

impl crate::App {
    /// `check` for the editor. Reads the problem's definition and writes nothing.
    pub async fn quiet_check(
        &self,
        design: Design,
        problem_id: Option<&str>,
        stop: impl Fn() -> bool + Send + 'static,
    ) -> crate::Result<Option<QuietCheck>> {
        let problem = match problem_id {
            Some(id) => Some(self.problem_def(id).await?),
            None => None,
        };
        let registry = self.registry().clone();
        tokio::task::spawn_blocking(move || check(&design, &registry, problem.as_ref(), &stop))
            .await
            .map_err(|e| crate::AppError::new(crate::AppErrorCode::Internal, e.to_string()))
    }
}

/// Every call of the run, by the ids at its two ends, over all request types.
fn calls(engine: &Engine, design: &Design) -> BTreeMap<(String, String), HopStat> {
    let mut out: BTreeMap<(String, String), HopStat> = BTreeMap::new();
    let ids: &Compiled = engine.compiled();
    debug_assert_eq!(ids.nodes.len(), design.nodes.len());
    for ((_, from, to), s) in engine.hops().map(|h| &h.stats).into_iter().flatten() {
        let (Some(a), Some(b)) = (
            design.nodes.get(*from as usize),
            design.nodes.get(*to as usize),
        ) else {
            continue;
        };
        let t = out.entry((a.id.clone(), b.id.clone())).or_default();
        t.sent += s.sent;
        t.net_us += s.net_us;
        t.served += s.served;
        t.at_us += s.at_us;
    }
    out
}

/// A design and what one run of it measured: what the rules read.
struct Measured<'a> {
    design: &'a Design,
    registry: &'a Registry,
    scenario: &'a Scenario,
    calls: BTreeMap<(String, String), HopStat>,
    result: &'a RunResult,
}

impl Measured<'_> {
    fn node(&self, id: &str) -> Option<&Node> {
        self.design.nodes.iter().find(|n| n.id == id)
    }
    fn served(&self, id: &str) -> f64 {
        self.result
            .nodes
            .iter()
            .find(|n| n.id == id)
            .map_or(0.0, |n| n.served)
    }
    /// A number the card sets, or its product's default.
    fn number(&self, n: &Node, key: &str) -> Option<f64> {
        let spec = self.registry.kind(n.kind);
        let own = n.props.get(key).or_else(|| {
            spec.flavour(n.flavour)
                .and_then(|f| f.overrides.iter().find(|o| o.key == key))
                .map(|o| &o.value)
        });
        match own.or_else(|| spec.prop(key).map(|p| &p.default)) {
            Some(PropValue::Number(v)) => Some(*v),
            _ => None,
        }
    }

    /// The first rule that fits, worst first.
    fn tip(&self, stop: &dyn Fn() -> bool) -> Result<Option<QuietTip>, Stopped> {
        if let Some(t) = self
            .over_limit()
            .or_else(|| self.slow_job())
            .or_else(|| self.no_cache())
        {
            return Ok(Some(t));
        }
        self.single_copy(stop)
    }

    /// A part above its limit. More copies when the part has copies; a cache when it is a store
    /// that answers repeated reads; else only the fact.
    fn over_limit(&self) -> Option<QuietTip> {
        let hot = self
            .result
            .nodes
            .iter()
            .filter(|n| n.kind != K::Client && (n.utilisation >= OVER_LIMIT || n.drops > 0.0))
            .max_by(|a, b| {
                a.utilisation
                    .total_cmp(&b.utilisation)
                    .then(b.id.cmp(&a.id))
            })?;
        let n = self.node(&hot.id)?;
        let fix = self
            .add_copies(n, hot.utilisation)
            .or_else(|| self.repeats().and_then(|_| self.add_cache(n)));
        Some(QuietTip {
            fact: QuietFact::OverLimit {
                part: n.id.clone(),
                util: percent(hot.utilisation),
            },
            fix,
        })
    }

    /// The user waits for a job that belongs in the background.
    fn slow_job(&self) -> Option<QuietTip> {
        let (edge, ms) = self
            .design
            .edges
            .iter()
            .filter(|e| matches!(e.protocol, P::Http | P::Grpc))
            .filter_map(|e| {
                let to = self.node(&e.to)?;
                let from = self.node(&e.from)?;
                let job = matches!(to.kind, K::Worker | K::Batch);
                let caller = matches!(from.kind, K::App | K::Micro | K::Serverless);
                // Measured when the traffic takes that call. The Sandbox's plain traffic stops
                // at the first service, so else the job's own time says how long the wait is.
                let measured = self
                    .calls
                    .get(&(e.from.clone(), e.to.clone()))
                    .filter(|s| s.served > 0.0)
                    .map(|s| s.at_us / s.served / 1000.0);
                let ms = measured.or_else(|| self.number(to, "service_ms"))?;
                (job && caller && ms >= SLOW_MS).then_some((e, ms))
            })
            .max_by(|a, b| a.1.total_cmp(&b.1).then(b.0.id.cmp(&a.0.id)))?;
        Some(QuietTip {
            fact: QuietFact::SlowJob {
                part: edge.to.clone(),
                ms: ms.round(),
            },
            fix: self.add_queue(edge),
        })
    }

    /// The share of the traffic that is reads which come back to the same items.
    fn repeats(&self) -> Option<f64> {
        let share: f64 = self
            .scenario
            .request_types
            .iter()
            .filter(|t| t.key_skew.is_some())
            .map(|t| t.share)
            .sum();
        (share > 0.0).then_some(share)
    }

    fn no_cache(&self) -> Option<QuietTip> {
        let reads = self.repeats()?;
        if self.design.nodes.iter().any(|n| n.kind == K::Cache) {
            return None;
        }
        let store = self
            .result
            .nodes
            .iter()
            .filter(|n| matches!(n.kind, K::Sql | K::Nosql | K::Graph | K::Search))
            .filter(|n| n.utilisation >= BUSY_STORE)
            .max_by(|a, b| {
                a.utilisation
                    .total_cmp(&b.utilisation)
                    .then(b.id.cmp(&a.id))
            })?;
        let n = self.node(&store.id)?;
        Some(QuietTip {
            fact: QuietFact::NoCache {
                part: n.id.clone(),
                util: percent(store.utilisation),
                reads_pct: percent(reads),
            },
            fix: Some(self.add_cache(n)?),
        })
    }

    /// One part whose loss stops the design: taken away for real, in a second short run.
    fn single_copy(&self, stop: &dyn Fn() -> bool) -> Result<Option<QuietTip>, Stopped> {
        let lone = |n: &&Node| {
            let store = matches!(n.kind, K::Sql | K::Nosql | K::Graph | K::Search);
            let replicated = self
                .design
                .edges
                .iter()
                .any(|e| e.protocol == P::Replicate && (e.from == n.id || e.to == n.id));
            let service = matches!(
                n.kind,
                K::Lb | K::Waf | K::Gateway | K::App | K::Micro | K::Worker | K::Dbproxy
            );
            (store && !replicated && self.replica_of(n).is_some())
                || (service && self.number(n, "instances") == Some(1.0))
        };
        // Stores first: a lost server is replaced, lost data is not. Then the busiest.
        let store = |n: &Node| matches!(n.kind, K::Sql | K::Nosql | K::Graph | K::Search);
        let Some(n) = self
            .design
            .nodes
            .iter()
            .filter(|n| self.served(&n.id) > 0.0)
            .filter(lone)
            .max_by(|a, b| {
                store(a)
                    .cmp(&store(b))
                    .then(self.served(&a.id).total_cmp(&self.served(&b.id)))
                    .then(b.id.cmp(&a.id))
            })
        else {
            return Ok(None);
        };
        let failed = self.loss_of(&n.id, self.design, stop)?;
        if failed < STOPS {
            return Ok(None);
        }
        let fix = if store(n) {
            self.replica_of(n)
        } else {
            self.add_copies(n, 1.0)
        };
        Ok(Some(QuietTip {
            fact: QuietFact::SingleCopy {
                part: n.id.clone(),
                failed_pct: percent(failed),
            },
            fix,
        }))
    }

    /// The share of the requests that fail once `id` is gone, in the last seconds of a short run.
    fn loss_of(&self, id: &str, design: &Design, stop: &dyn Fn() -> bool) -> Result<f64, Stopped> {
        let mut s = self.scenario.clone();
        s.duration_s = LOSS_AT_S + LOSS_S;
        s.chaos.push(ChaosEvent::Kill {
            target: Selector {
                id: Some(id.to_owned()),
                ..Default::default()
            },
            at: LOSS_AT_S,
            for_s: None,
        });
        let compiled: Result<Compiled, SimError> =
            compile(design, self.registry, &s, &SimOptions::default());
        let Ok(c) = compiled else { return Ok(0.0) };
        let r = run(Engine::new(Arc::new(c), SANDBOX_SEED), stop)?.result();
        let (mut ok, mut bad) = (0.0, 0.0);
        for x in r
            .series
            .iter()
            .filter(|x| f64::from(x.t) >= LOSS_AT_S && f64::from(x.t) < s.duration_s)
        {
            ok += x.ok;
            bad += x.errors;
        }
        Ok(if ok + bad > 0.0 {
            bad / (ok + bad)
        } else {
            0.0
        })
    }

    // The changes ---------------------------------------------------------------------------

    fn changed(
        &self,
        kind: QuietFixKind,
        f: impl FnOnce(&mut Design) -> Option<()>,
    ) -> Option<QuietFix> {
        let mut design = self.design.clone();
        f(&mut design)?;
        ka_core::validate(&design, self.registry)
            .is_empty()
            .then_some(QuietFix { kind, design })
    }

    /// Enough copies to bring the part to about 60% busy (at least one more).
    fn add_copies(&self, n: &Node, util: f64) -> Option<QuietFix> {
        let key = "instances";
        let spec = self.registry.kind(n.kind).prop(key)?;
        let now = self.number(n, key)?;
        let to = PropValue::Number((now * util / 0.6).ceil().max(now + 1.0));
        if !spec.accepts(&to) {
            return None;
        }
        self.changed(QuietFixKind::AddCopies, |d| {
            let m = d.nodes.iter_mut().find(|m| m.id == n.id)?;
            m.props.insert(key.to_owned(), to);
            Some(())
        })
    }

    /// A cache beside every service that reads from the store.
    fn add_cache(&self, store: &Node) -> Option<QuietFix> {
        if self.design.nodes.iter().any(|n| n.kind == K::Cache) {
            return None;
        }
        let readers: Vec<String> = self
            .design
            .edges
            .iter()
            .filter(|e| e.to == store.id && e.protocol == P::Query)
            .filter(|e| {
                self.node(&e.from).is_some_and(|n| {
                    matches!(n.kind, K::App | K::Micro | K::Serverless | K::Worker)
                })
            })
            .map(|e| e.from.clone())
            .collect();
        if readers.is_empty() {
            return None;
        }
        self.changed(QuietFixKind::AddCache, |d| {
            let id = add_node(d, self.registry, K::Cache, store.position)?;
            for from in readers {
                add_edge(d, &from, &id, P::Query);
            }
            Some(())
        })
    }

    /// A queue between the caller and the slow part.
    fn add_queue(&self, call: &Edge) -> Option<QuietFix> {
        let (a, b) = (
            self.node(&call.from)?.position,
            self.node(&call.to)?.position,
        );
        self.changed(QuietFixKind::AddQueue, |d| {
            let mid = Point {
                x: (a.x + b.x) / 2.0,
                y: (a.y + b.y) / 2.0,
            };
            let id = add_node(d, self.registry, K::Queue, mid)?;
            d.edges.retain(|e| e.id != call.id);
            add_edge(d, &call.from, &id, P::Publish);
            add_edge(d, &id, &call.to, P::Consume);
            Some(())
        })
    }

    /// A second store of the same product that copies the first.
    fn replica_of(&self, store: &Node) -> Option<QuietFix> {
        self.changed(QuietFixKind::AddReplica, |d| {
            let id = add_node(d, self.registry, store.kind, store.position)?;
            let m = d.nodes.iter_mut().find(|m| m.id == id)?;
            m.flavour = store.flavour;
            m.props = store.props.clone();
            m.group_id = None;
            // Whoever talks to the store talks to its copy too.
            let callers: Vec<(String, P)> = d
                .edges
                .iter()
                .filter(|e| e.to == store.id && e.protocol == P::Query)
                .map(|e| (e.from.clone(), e.protocol))
                .collect();
            for (from, p) in callers {
                add_edge(d, &from, &id, p);
            }
            add_edge(d, &store.id, &id, P::Replicate);
            Some(())
        })
    }
}

/// A new id: `<stem>-tip`, then `-tip2`, … whatever is free.
fn free_id(d: &Design, stem: &str) -> String {
    let taken = |id: &str| d.nodes.iter().any(|n| n.id == id) || d.edges.iter().any(|e| e.id == id);
    (1u32..)
        .map(|i| {
            if i == 1 {
                format!("{stem}-tip")
            } else {
                format!("{stem}-tip{i}")
            }
        })
        .find(|id| !taken(id))
        .expect("there is always a free number")
}

fn add_edge(d: &mut Design, from: &str, to: &str, protocol: P) {
    let id = free_id(d, "edge");
    d.edges.push(Edge {
        id,
        from: from.to_owned(),
        to: to.to_owned(),
        protocol,
    });
}

/// A card of `kind` on the free spot nearest to `near`, on the grid.
fn add_node(d: &mut Design, registry: &Registry, kind: K, near: Point) -> Option<String> {
    let spec = registry.kind(kind);
    let free = |p: Point| {
        d.nodes.iter().all(|n| {
            (n.position.x - p.x).abs() >= CARD.0 + 24.0
                || (n.position.y - p.y).abs() >= CARD.1 + 48.0
        })
    };
    let mut best: Option<(f64, Point)> = None;
    for row in -6i32..=6 {
        for col in -5i32..=5 {
            let p = Point {
                x: ((near.x + f64::from(col) * 240.0) / GRID).round() * GRID,
                y: ((near.y + f64::from(row) * 128.0) / GRID).round() * GRID,
            };
            // Beside is better than above or below: it keeps the rows of the drawing.
            let far =
                (p.x - near.x).abs() + (p.y - near.y).abs() * 1.9 + if col < 0 { 8.0 } else { 0.0 };
            if best.is_none_or(|(b, _)| far < b) && free(p) {
                best = Some((far, p));
            }
        }
    }
    let position = best?.1;
    let id = free_id(d, kind.id());
    d.nodes.push(Node {
        id: id.clone(),
        kind,
        flavour: spec.default_flavour,
        label: String::new(),
        position,
        props: BTreeMap::new(),
        group_id: None,
    });
    Some(id)
}

#[cfg(test)]
#[path = "quiet_tests.rs"]
mod tests;
