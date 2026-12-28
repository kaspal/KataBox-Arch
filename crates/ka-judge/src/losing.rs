//! What happens when a part is gone (ADR 0041): the measurements behind the review's questions
//! ("we switched it off: 66.7% fail") and behind strict mode. Nothing here changes a verdict or
//! a score; a problem's own tests stay the judge.
//!
//! Every measurement is one run of the problem's calm visible test with one incident in it, on
//! the ordinary simulator with that test's own seed: the same design always gives the same
//! numbers.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use ka_core::loss::{Front, LeftOut, Losing, front, losing};
use ka_core::problem::{ProblemDef, TestDef};
use ka_core::scenario::{ChaosEvent, Scenario, Selector};
use ka_core::{ComponentKind as K, Design, Protocol as P, Registry};
use ka_sim::{Compiled, DRAIN_US, Engine, RunResult, compile};
use serde::Serialize;

/// The part goes away after a third of the test: 20 of 60 seconds.
pub const LOSS_AT: f64 = 1.0 / 3.0;
/// The share that may fail where a problem's own incident tests say nothing.
pub const MAY_FAIL: f64 = 0.02;

/// Somebody asked the measurement to end.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stopped;

/// The traffic the parts are lost in: the first visible test where nothing goes wrong, else the
/// first visible one, without its incidents.
pub fn calm_test(def: &ProblemDef) -> Option<&TestDef> {
    let visible = || def.tests.iter().filter(|t| !t.hidden);
    visible()
        .find(|t| t.chaos.is_empty())
        .or_else(|| visible().next())
}

/// The simulator's options for these runs: the problem's own, but never more than this many
/// requests a second one by one. A share of failed requests needs no more, and the one problem
/// that simulates 60,000 would keep the user waiting for most of a minute.
const SAMPLE_CAP: f64 = 20_000.0;

pub fn options(def: &ProblemDef) -> ka_sim::SimOptions {
    let own = crate::options(def);
    ka_sim::SimOptions {
        sample_cap: own.sample_cap.min(SAMPLE_CAP),
    }
}

/// When the part goes away in `test`, in seconds.
pub fn loss_at(test: &TestDef) -> f64 {
    (test.duration_s * LOSS_AT).round()
}

/// What a design may lose and still "survive".
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct MayFail {
    /// The share of the requests.
    pub share: f64,
    /// Lost messages, where the problem limits them.
    pub lost: Option<f64>,
}

/// What the problem allows when a part dies: the share it writes down for its own tests in which
/// a part dies, the strictest that is not 0; 2% where it says nothing. A test that only repeats
/// the problem's everyday limit says nothing about an incident.
pub fn may_fail(def: &ProblemDef) -> MayFail {
    let share = def
        .tests
        .iter()
        .filter(|t| {
            t.chaos.iter().any(|c| {
                matches!(
                    c,
                    ChaosEvent::Kill { .. }
                        | ChaosEvent::Partition { .. }
                        | ChaosEvent::Spot { .. }
                )
            })
        })
        .filter_map(|t| {
            let own = t.pass.as_ref()?;
            own.error_rate.or(own.availability.map(|a| 1.0 - a))
        })
        .filter(|s| *s > 0.0)
        .fold(f64::INFINITY, f64::min);
    MayFail {
        share: if share.is_finite() { share } else { MAY_FAIL },
        lost: def.pass.lost,
    }
}

/// What the loss does, in one word each; the sentence is the UI's.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Outcome {
    /// Requests go on failing until the part is back.
    Stops,
    /// Requests fail for a moment, then the others carry on.
    Hiccup,
    /// Users see nothing, and work in the background isn't done.
    WorkStops,
    /// Messages are gone.
    Loses,
    /// Nothing worth a question.
    Nothing,
}

/// The part that has the most extra work when another one is gone.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Busier {
    pub part: String,
    /// Busy share after the loss, with everything running and without the part, 0..=1.
    pub before: f64,
    pub after: f64,
}

/// What a run without the part measured.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Loss {
    /// The card that is gone, or loses a copy.
    pub part: String,
    /// How many copies the card stood for; 1: it exists once and the whole card is gone.
    pub copies: u32,
    /// The share of the requests that failed over the whole test, 0..=1.
    pub failed: f64,
    /// The share whose work in the background was never done because of the loss, 0..=1.
    pub undone: f64,
    pub p95_ms: f64,
    /// p95 of the same test with everything running.
    pub calm_p95_ms: f64,
    /// Messages lost.
    pub lost: f64,
    /// Within what the problem allows (`may_fail`).
    pub survives: bool,
    pub outcome: Outcome,
    /// The part the loss makes much busier, if any.
    pub busier: Option<Busier>,
}

/// A card the review does not switch off.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Skipped {
    pub part: String,
    pub why: LeftOut,
}

/// The parts of a design on a problem's calm test, ready to be switched off one by one.
pub struct Losses<'a> {
    design: &'a Design,
    registry: &'a Registry,
    scenario: Scenario,
    seed: u64,
    opts: ka_sim::SimOptions,
    may: MayFail,
    at_s: f64,
    calm: RunResult,
    calm_undone: f64,
    /// Every card that can be lost, in the design's order, with how many copies it stands for.
    pub parts: Vec<(String, u32)>,
    pub skipped: Vec<Skipped>,
}

/// Run to the end in steps of one simulated second, so a run nobody needs any more ends soon.
fn run(
    design: &Design,
    registry: &Registry,
    scenario: &Scenario,
    seed: u64,
    opts: &ka_sim::SimOptions,
    stop: &(dyn Fn() -> bool + Sync),
) -> Result<Option<(RunResult, f64)>, Stopped> {
    let Ok(c) = compile(design, registry, scenario, opts) else {
        return Ok(None);
    };
    let mut e = Engine::new(Arc::new(c), seed);
    let end = e.duration_us() + DRAIN_US;
    let mut at = 0;
    while at < end {
        if stop() {
            return Err(Stopped);
        }
        at = (at + 1_000_000).min(end);
        e.advance_to(at);
    }
    let undone = e.undone();
    Ok(Some((e.result(), undone)))
}

impl<'a> Losses<'a> {
    /// Measures the calm run. `None`: the design can't run on this problem.
    pub fn new(
        def: &ProblemDef,
        design: &'a Design,
        registry: &'a Registry,
        stop: &(dyn Fn() -> bool + Sync),
    ) -> Result<Option<Losses<'a>>, Stopped> {
        let Some(test) = calm_test(def) else {
            return Ok(None);
        };
        if !ka_core::validate(design, registry).is_empty() {
            return Ok(None);
        }
        let mut scenario = def.scenario(test);
        scenario.chaos.clear();
        let seed = crate::test_seed(&def.id, &test.id);
        let opts = options(def);
        let Ok(compiled) = compile(design, registry, &scenario, &opts) else {
            return Ok(None);
        };
        let Some((calm, calm_undone)) = run(design, registry, &scenario, seed, &opts, stop)? else {
            return Ok(None);
        };
        let (parts, skipped) = lose_list(design, registry, &compiled, &calm);
        Ok(Some(Losses {
            design,
            registry,
            seed,
            opts,
            may: may_fail(def),
            at_s: loss_at(test),
            scenario,
            calm,
            calm_undone,
            parts,
            skipped,
        }))
    }

    /// When a part goes away, in seconds.
    pub fn at_s(&self) -> f64 {
        self.at_s
    }

    /// What the calm run measured.
    pub fn calm(&self) -> &RunResult {
        &self.calm
    }

    /// One run without `part` (or without one of its copies).
    pub fn lose(
        &self,
        part: &str,
        copies: u32,
        stop: &(dyn Fn() -> bool + Sync),
    ) -> Result<Loss, Stopped> {
        self.lose_by(part, copies, loss_event(part, copies, self.at_s), stop)
    }

    /// One run without a whole zone and every card in it (a drill's "Which one?").
    pub fn lose_zone(&self, zone: &str, stop: &(dyn Fn() -> bool + Sync)) -> Result<Loss, Stopped> {
        self.lose_by(zone, 1, zone_event(zone, self.at_s), stop)
    }

    fn lose_by(
        &self,
        part: &str,
        copies: u32,
        event: ChaosEvent,
        stop: &(dyn Fn() -> bool + Sync),
    ) -> Result<Loss, Stopped> {
        let mut s = self.scenario.clone();
        s.chaos.push(event);
        let measured = run(self.design, self.registry, &s, self.seed, &self.opts, stop)?;
        let (r, undone) = measured.expect("the calm run compiled the same design");
        let share = |v: f64| {
            if r.requests > 0.0 {
                v / r.requests
            } else {
                0.0
            }
        };
        // Some work is still on its way when every test ends: only what the loss adds counts.
        let mut undone = share((undone - self.calm_undone).max(0.0));
        let unfinished = |r: &RunResult| r.jobs.iter().filter(|j| j.completion_s.is_none()).count();
        let (before, after) = (unfinished(&self.calm), unfinished(&r));
        if after > before && !r.jobs.is_empty() {
            undone = undone.max((after - before) as f64 / r.jobs.len() as f64);
        }
        let undone = undone.min(1.0);
        let survives = r.error_rate <= self.may.share
            && undone <= self.may.share
            && self.may.lost.is_none_or(|l| r.lost <= l);
        let outcome = if survives {
            Outcome::Nothing
        } else if r.error_rate > self.may.share {
            // Still failing at the end of the test, seconds after every health check?
            let from = (self.at_s + (self.scenario.duration_s - self.at_s) * 0.5) as usize;
            let late = &r.series[from.min(r.series.len())..];
            let failed: f64 = late.iter().map(|s| s.errors).sum();
            let sent: f64 = late.iter().map(|s| s.requests).sum();
            if failed > sent * self.may.share {
                Outcome::Stops
            } else {
                Outcome::Hiccup
            }
        } else if undone > self.may.share {
            Outcome::WorkStops
        } else {
            Outcome::Loses
        };
        Ok(Loss {
            part: part.to_owned(),
            copies,
            failed: r.error_rate,
            undone,
            p95_ms: r.latency.p95_ms,
            calm_p95_ms: self.calm.latency.p95_ms,
            lost: r.lost,
            survives,
            outcome,
            busier: self.busier(part, &r),
        })
    }

    /// The part whose work grew most once the loss was noticed: at least ten points more, and
    /// at least a quarter busy.
    fn busier(&self, part: &str, r: &RunResult) -> Option<Busier> {
        let from = self.at_s as usize + 5;
        let busy = |u: &[f64]| {
            let late = &u[from.min(u.len())..];
            late.iter().sum::<f64>() / late.len().max(1) as f64
        };
        self.calm
            .nodes
            .iter()
            .zip(&r.nodes)
            .filter(|(b, _)| b.kind != K::Client && b.id != part)
            .map(|(b, a)| Busier {
                part: b.id.clone(),
                before: busy(&b.util_series),
                after: busy(&a.util_series),
            })
            .filter(|b| b.after >= 0.25 && b.after - b.before >= 0.10)
            .max_by(|a, b| (a.after - a.before).total_cmp(&(b.after - b.before)))
    }

    /// Lose each of `parts` in its own run, a few runs at a time. The runs don't share
    /// anything, so the answers are the same as one after the other, in the order of `parts`.
    pub fn lose_each(
        &self,
        parts: &[(String, u32)],
        stop: &(dyn Fn() -> bool + Sync),
    ) -> Result<Vec<Loss>, Stopped> {
        let threads = std::thread::available_parallelism()
            .map_or(1, |n| n.get() / 2)
            .clamp(1, 4)
            .min(parts.len().max(1));
        let next = AtomicUsize::new(0);
        let mut done: Vec<(usize, Result<Loss, Stopped>)> = std::thread::scope(|s| {
            let workers: Vec<_> = (0..threads)
                .map(|_| {
                    s.spawn(|| {
                        let mut mine = Vec::new();
                        loop {
                            let i = next.fetch_add(1, Ordering::Relaxed);
                            let Some((part, copies)) = parts.get(i) else {
                                break;
                            };
                            let loss = self.lose(part, *copies, stop);
                            let stopped = loss.is_err();
                            mine.push((i, loss));
                            if stopped {
                                break;
                            }
                        }
                        mine
                    })
                })
                .collect();
            workers
                .into_iter()
                .flat_map(|w| w.join().expect("a run doesn't panic"))
                .collect()
        });
        done.sort_by_key(|(i, _)| *i);
        if done.len() < parts.len() {
            return Err(Stopped);
        }
        done.into_iter().map(|(_, l)| l).collect()
    }

    /// The questions behind "what happens when it dies?": every card that exists once and that
    /// the design doesn't survive losing, the worst first.
    pub fn alone(&self, stop: &(dyn Fn() -> bool + Sync)) -> Result<Vec<Loss>, Stopped> {
        let once: Vec<_> = self.parts.iter().filter(|p| p.1 == 1).cloned().collect();
        let mut out = self.lose_each(&once, stop)?;
        out.retain(|l| !l.survives);
        // Stable: equal losses stay in the design's order.
        out.sort_by(|a, b| {
            (b.failed.max(b.undone))
                .total_cmp(&a.failed.max(a.undone))
                .then(b.lost.total_cmp(&a.lost))
        });
        Ok(out)
    }

    pub fn may_fail(&self) -> MayFail {
        self.may
    }
}

/// Strict mode: every part a design could lose, lost once, each in its own run, and the
/// problem's ordinary tests.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Strict {
    /// Every card that was lost (or lost a copy), in the design's order.
    pub losses: Vec<Loss>,
    pub skipped: Vec<Skipped>,
    pub may: MayFail,
    /// When a part goes away, in seconds.
    pub at_s: f64,
    /// Every ordinary test, budget included.
    pub tests_passed: bool,
    pub cost_month: f64,
    pub budget_usd: f64,
    /// It survives everything and passes the tests.
    pub passed: bool,
}

/// How a design did in the ordinary tests.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Ordinary {
    pub passed: bool,
    pub cost_month: f64,
}

impl Ordinary {
    pub fn of(j: &crate::Judgement) -> Self {
        Ordinary {
            passed: j.verdict == crate::Verdict::Accepted,
            cost_month: j.cost_month,
        }
    }
}

/// `known`: how this very design did in the ordinary tests, when it was just judged.
/// `None`: the design can't run on this problem.
pub fn strict(
    def: &ProblemDef,
    design: &Design,
    registry: &Registry,
    known: Option<Ordinary>,
    stop: &(dyn Fn() -> bool + Sync),
) -> Result<Option<Strict>, Stopped> {
    let Some(l) = Losses::new(def, design, registry, stop)? else {
        return Ok(None);
    };
    let losses = l.lose_each(&l.parts, stop)?;
    let o = known.unwrap_or_else(|| Ordinary::of(&crate::judge(def, design, registry, 1.0)));
    Ok(Some(Strict {
        passed: o.passed && losses.iter().all(|x| x.survives),
        may: l.may,
        at_s: l.at_s,
        skipped: l.skipped,
        losses,
        tests_passed: o.passed,
        cost_month: o.cost_month,
        budget_usd: def.nfr.budget_usd,
    }))
}

/// The incident itself: the whole card, or one of its copies.
pub fn loss_event(part: &str, copies: u32, at: f64) -> ChaosEvent {
    let target = Selector {
        id: Some(part.to_owned()),
        ..Default::default()
    };
    if copies >= 2 {
        ChaosEvent::LoseCopy { target, at }
    } else {
        ChaosEvent::Kill {
            target,
            at,
            for_s: None,
        }
    }
}

/// A whole zone goes dark, with every card in it.
pub fn zone_event(zone: &str, at: f64) -> ChaosEvent {
    ChaosEvent::Partition {
        zone: zone.to_owned(),
        at,
        for_s: None,
    }
}

/// Which cards can be lost, and which are left out and why. A card nothing went through in the
/// calm run is left out as not on the path.
fn lose_list(
    design: &Design,
    registry: &Registry,
    compiled: &Compiled,
    calm: &RunResult,
) -> (Vec<(String, u32)>, Vec<Skipped>) {
    let (mut parts, mut skipped) = (Vec::new(), Vec::new());
    for ((n, c), r) in design.nodes.iter().zip(&compiled.nodes).zip(&calm.nodes) {
        let how = losing(registry, n, c.spec.instances);
        // Connections and brokers' queues are served without a "service": they count as used.
        let used = r.served > 0.0 || matches!(n.kind, K::Ws | K::Mqtt | K::Media);
        // A store that only takes over when another one dies is a part too: losing it may show
        // nothing, and that is an answer.
        let spare = design
            .edges
            .iter()
            .any(|e| e.protocol == P::Replicate && (e.from == n.id || e.to == n.id));
        match how {
            Losing::LeftOut(why) => skipped.push(Skipped {
                part: n.id.clone(),
                why,
            }),
            _ if !used && !spare => skipped.push(Skipped {
                part: n.id.clone(),
                why: LeftOut::NotOnThePath,
            }),
            Losing::Whole => parts.push((n.id.clone(), 1)),
            Losing::OneOf(k) => parts.push((n.id.clone(), k)),
        }
    }
    (parts, skipped)
}

/// The servers that several clients' requests reach with nothing in front that chooses one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NoBalancer {
    /// The server cards clients reach, in the design's order.
    pub servers: Vec<String>,
    /// All their copies together.
    pub copies: u32,
}

/// The rule of the missing load balancer: following the clients' own requests (through a
/// firewall or a rate limiter, which pass them on), they arrive at one server card with several
/// copies or at several server cards. A balancer, DNS, a CDN, a gateway or a hosted service on
/// the way shares them out, and there is nothing to ask.
pub fn no_balancer(design: &Design, registry: &Registry, def: &ProblemDef) -> Option<NoBalancer> {
    let test = calm_test(def)?;
    let compiled = compile(design, registry, &def.scenario(test), &options(def)).ok()?;
    let at = |id: &str| design.nodes.iter().position(|n| n.id == id);
    let next = |i: usize| {
        design
            .edges
            .iter()
            .filter(move |e| {
                e.from == design.nodes[i].id && matches!(e.protocol, P::Http | P::Grpc | P::Ws)
            })
            .filter_map(move |e| at(&e.to))
    };
    for (i, _) in design
        .nodes
        .iter()
        .enumerate()
        .filter(|(_, n)| n.kind == K::Client)
    {
        let (mut servers, mut seen, mut todo) = (Vec::new(), vec![i], vec![i]);
        while let Some(x) = todo.pop() {
            for y in next(x) {
                if seen.contains(&y) {
                    continue;
                }
                seen.push(y);
                match front(design.nodes[y].kind) {
                    Front::Server => servers.push(y),
                    Front::Passes => todo.push(y),
                    Front::Spreads | Front::Other => {}
                }
            }
        }
        servers.sort_unstable();
        let copies: f64 = servers
            .iter()
            .map(|&s| {
                let scales = compiled
                    .scaling
                    .iter()
                    .any(|g| g.max >= 2.0 && g.members.contains(&(s as u32)));
                let now = compiled.nodes[s].spec.instances;
                if scales { now.max(2.0) } else { now }
            })
            .sum();
        if servers.len() >= 2 || copies >= 2.0 {
            return Some(NoBalancer {
                servers: servers
                    .iter()
                    .map(|&s| design.nodes[s].id.clone())
                    .collect(),
                copies: copies.round() as u32,
            });
        }
    }
    None
}

#[cfg(test)]
#[path = "losing_tests.rs"]
mod tests;
