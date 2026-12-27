//! `ka-pack strict` (1.1, ADR 0041): find a design that proves a problem's strict mode can be
//! passed: it survives the loss of each part and passes the ordinary tests within the budget.
//!
//! The search starts from the designs we already have (the reference, then the half-cost proof,
//! which leaves the most budget) and repairs one dying part at a time: a second copy where the
//! card has a setting for it, a second card where it hasn't. When everything survives but the
//! budget is over, it takes the cost search's moves that keep both. Everything is
//! deterministic. What it finds is stored as `strict.kbarch` and checked with every
//! `validate --run`; no user ever sees it.

use std::path::Path;

use ka_core::{ComponentKind as K, Design, Edge, PropValue, Protocol, Registry};
use ka_judge::Verdict;
use ka_judge::losing::{Loss, Losses, Strict, strict};

use crate::challenge::{moves, num};
use crate::problems::ProblemDir;

pub const FILE: &str = "strict.kbarch";

fn go() -> bool {
    false
}

fn measure(p: &ProblemDir, d: &Design, registry: &Registry) -> Option<Strict> {
    strict(&p.def, d, registry, None, &go).ok().flatten()
}

/// What `d` still fails, for a message; empty: it passes.
pub fn fails(p: &ProblemDir, d: &Design, registry: &Registry) -> String {
    let Some(s) = measure(p, d, registry) else {
        return "it doesn't run on this problem".into();
    };
    let mut out: Vec<String> = s.losses.iter().filter(|l| !l.survives).map(said).collect();
    if !s.tests_passed {
        let j = ka_judge::judge(&p.def, d, registry, 1.0);
        out.push(format!(
            "the ordinary tests say {:?} (${:.0} of ${:.0})",
            j.verdict, s.cost_month, s.budget_usd
        ));
    }
    out.join("; ")
}

fn said(l: &Loss) -> String {
    format!(
        "{}{}: {:.1}% fail, {:.1}% undone, {:.0} lost",
        l.part,
        if l.copies > 1 {
            format!(" (1 of {})", l.copies)
        } else {
            String::new()
        },
        l.failed * 100.0,
        l.undone * 100.0,
        l.lost
    )
}

fn set(d: &Design, i: usize, key: &str, v: f64) -> Design {
    let mut c = d.clone();
    c.nodes[i].props.insert(key.into(), PropValue::Number(v));
    c
}

/// A second card like card `i`, wired the same way. A database's copy follows it.
fn second(d: &Design, i: usize, replicate: bool) -> Design {
    let mut c = d.clone();
    let of = d.nodes[i].id.clone();
    let id = (2..)
        .map(|k| format!("{of}-{k}"))
        .find(|id| d.nodes.iter().all(|n| &n.id != id))
        .expect("some number is free");
    let mut n = d.nodes[i].clone();
    n.id = id.clone();
    n.position.x += 40.0;
    n.position.y += 150.0;
    c.nodes.push(n);
    let mut add = |from: String, to: String, like: &Edge| {
        let mut e = like.clone();
        e.id = format!("{}-{}-{id}", e.id, c.edges.len());
        (e.from, e.to) = (from, to);
        c.edges.push(e);
    };
    for e in &d.edges {
        if e.protocol == Protocol::Replicate && replicate {
            continue;
        }
        if e.to == of {
            add(e.from.clone(), id.clone(), e);
        } else if e.from == of {
            add(id.clone(), e.to.clone(), e);
        }
    }
    if replicate && let Some(like) = d.edges.first() {
        let mut like = like.clone();
        like.protocol = Protocol::Replicate;
        add(of, id.clone(), &like);
    }
    c
}

/// Repairs worth a try for a card whose loss the design doesn't survive, the cheapest first.
fn repairs(d: &Design, l: &Loss, registry: &Registry) -> Vec<Design> {
    let Some(i) = d.nodes.iter().position(|n| n.id == l.part) else {
        return Vec::new();
    };
    let n = &d.nodes[i];
    let mut out = Vec::new();
    // An autoscaled card runs with its group's range.
    let group = n.group_id.as_ref().and_then(|g| {
        d.groups
            .iter()
            .position(|x| &x.id == g && x.scaling.is_some())
    });
    if let Some(g) = group {
        for v in [2.0, 3.0, 4.0, 6.0] {
            let mut c = d.clone();
            if let Some(s) = c.groups[g].scaling.as_mut() {
                let at = |k: &str| match s.props.get(k) {
                    Some(PropValue::Number(x)) => *x,
                    _ => 1.0,
                };
                if at("min_instances") >= v {
                    continue;
                }
                let max = at("max_instances").max(v);
                s.props.insert("min_instances".into(), PropValue::Number(v));
                s.props
                    .insert("max_instances".into(), PropValue::Number(max));
            }
            out.push(c);
        }
    }
    match n.kind {
        K::Nosql => out.push(set(d, i, "replication_factor", 3.0)),
        K::Search => out.push(set(d, i, "replicas", 1.0)),
        K::Sql => out.extend([second(d, i, true), second(d, i, false)]),
        K::Vector | K::Ratelimit => out.extend([second(d, i, false), second(d, i, true)]),
        kind => {
            let key = if kind == K::Cache {
                "nodes"
            } else {
                "instances"
            };
            let now = num(d, i, key, registry).unwrap_or(1.0);
            let more = if kind == K::Coord {
                vec![3.0, 5.0]
            } else {
                vec![
                    now + 1.0,
                    now + 2.0,
                    (now * 1.5).ceil(),
                    now * 2.0,
                    now * 3.0,
                ]
            };
            for v in more.into_iter().filter(|v| *v > now) {
                out.push(set(d, i, key, v));
            }
            out.push(second(d, i, false));
        }
    }
    out.retain(|c| ka_core::validate(c, registry).is_empty());
    out
}

fn bad(l: &Loss) -> f64 {
    if l.survives {
        0.0
    } else {
        1.0 + l.failed.max(l.undone) + if l.lost > 0.0 { 0.5 } else { 0.0 }
    }
}

/// How bad losing `part` still is: the worst of the card and the copies made of it.
fn after(p: &ProblemDir, d: &Design, part: &str, registry: &Registry) -> Option<f64> {
    let l = Losses::new(&p.def, d, registry, &go).ok().flatten()?;
    let like = format!("{part}-");
    let of: Vec<_> = l
        .parts
        .iter()
        .filter(|x| x.0 == part || x.0.starts_with(&like))
        .cloned()
        .collect();
    let all = l.lose_each(&of, &go).ok()?;
    Some(all.iter().map(bad).fold(0.0, f64::max))
}

/// Repair `d` until everything survives, or nothing helps.
fn repair(p: &ProblemDir, mut d: Design, registry: &Registry) -> (Design, Option<Strict>) {
    for _ in 0..24 {
        let Some(s) = measure(p, &d, registry) else {
            return (d, None);
        };
        let mut dying: Vec<&Loss> = s.losses.iter().filter(|l| !l.survives).collect();
        if dying.is_empty() {
            return (d, Some(s));
        }
        dying.sort_by(|a, b| bad(b).total_cmp(&bad(a)));
        let mut better = None;
        'parts: for l in &dying {
            let mut best: Option<(f64, Design)> = None;
            for c in repairs(&d, l, registry) {
                let Some(v) = after(p, &c, &l.part, registry) else {
                    continue;
                };
                if v == 0.0 {
                    better = Some(c);
                    break 'parts;
                }
                if v < bad(l) - 0.002 && best.as_ref().is_none_or(|b| v < b.0) {
                    best = Some((v, c));
                }
            }
            if let Some((_, c)) = best {
                better = Some(c);
                break;
            }
        }
        match better {
            Some(c) => d = c,
            None => return (d, Some(s)),
        }
    }
    let s = measure(p, &d, registry);
    (d, s)
}

/// Everything survives, but an ordinary test is broken: give the part it names more copies.
fn steady(p: &ProblemDir, mut d: Design, registry: &Registry) -> Design {
    let free = {
        let mut f = p.def.clone();
        f.nfr.budget_usd = f64::MAX;
        f
    };
    // How many tests hold, then how little fails in the others.
    let good = |d: &Design| {
        let j = ka_judge::judge(&free, d, registry, 1.0);
        let ok = j
            .tests
            .iter()
            .filter(|t| t.verdict == Verdict::Accepted)
            .count();
        let failing: f64 = j.tests.iter().map(|t| t.error_rate).sum();
        let slow: f64 = j.tests.iter().map(|t| t.p95_ms).sum();
        (ok as f64 - failing - slow * 1e-6, ok == j.tests.len(), j)
    };
    let (mut v, mut all, mut j) = good(&d);
    for _ in 0..12 {
        if all {
            break;
        }
        let mut best = None;
        for t in j.tests.iter().filter(|t| t.verdict != Verdict::Accepted) {
            let named = t.bottleneck.iter().map(|b| b.node.clone());
            for part in named.chain(d.nodes.iter().map(|n| n.id.clone())) {
                let l = Loss {
                    part,
                    copies: 1,
                    failed: 0.0,
                    undone: 0.0,
                    p95_ms: 0.0,
                    calm_p95_ms: 0.0,
                    lost: 0.0,
                    survives: false,
                    outcome: ka_judge::losing::Outcome::Nothing,
                    busier: None,
                };
                for c in repairs(&d, &l, registry) {
                    let g = good(&c);
                    if g.0 > v + 1e-4 && best.as_ref().is_none_or(|(b, _): &(_, Design)| g.0 > *b) {
                        best = Some((g.0, c));
                    }
                }
                if best.is_some() {
                    break;
                }
            }
            if best.is_some() {
                break;
            }
        }
        let Some((_, c)) = best else { break };
        d = c;
        (v, all, j) = good(&d);
    }
    d
}

/// Over the budget: the cost search's moves, as long as the tests hold and nothing dies.
fn cheaper(p: &ProblemDir, mut d: Design, registry: &Registry) -> Option<Design> {
    let mut free = p.def.clone();
    free.nfr.budget_usd = f64::MAX;
    let price = |d: &Design| {
        let j = ka_judge::judge(&free, d, registry, 1.0);
        (j.verdict == Verdict::Accepted).then_some(j.cost_month)
    };
    let mut cost = price(&d)?;
    let mut left = 400;
    'again: while cost > p.def.nfr.budget_usd {
        for c in moves(&d, registry) {
            if !ka_core::validate(&c, registry).is_empty() {
                continue;
            }
            left -= 1;
            if left == 0 {
                return None;
            }
            let Some(v) = price(&c).filter(|v| *v < cost - 0.5) else {
                continue;
            };
            if measure(p, &c, registry).is_some_and(|s| s.losses.iter().all(|l| l.survives)) {
                (d, cost) = (c, v);
                continue 'again;
            }
        }
        return None;
    }
    Some(d)
}

/// A design that passes strict mode, or what the best try still fails.
pub fn search(p: &ProblemDir, registry: &Registry) -> (Option<Design>, String) {
    let own = p.strict.iter().map(|d| ("the stored proof", d));
    let seeds = own
        .chain([("the reference", &p.reference)])
        .chain(p.challenge.iter().map(|d| ("the half-cost proof", d)));
    let mut log = Vec::new();
    for (name, seed) in seeds {
        let (d, s) = repair(p, seed.clone(), registry);
        let Some(s) = s else {
            log.push(format!("{name} doesn't run"));
            continue;
        };
        if s.passed {
            return (
                Some(d),
                format!("from {name}: ${:.0} of ${:.0}", s.cost_month, s.budget_usd),
            );
        }
        let mut d = d;
        if s.losses.iter().all(|l| l.survives) {
            d = steady(p, d, registry);
            // More copies change what a loss does: look again.
            d = repair(p, d, registry).0;
            if let Some(c) = cheaper(p, d.clone(), registry)
                && fails(p, &c, registry).is_empty()
            {
                return (Some(c), format!("from {name}, made steadier or cheaper"));
            }
        }
        log.push(format!("{name}: {}", fails(p, &d, registry)));
    }
    (None, format!("NONE. {}", log.join(" | ")))
}

pub fn write(
    root: &Path,
    p: &ProblemDir,
    mut d: Design,
    registry: &Registry,
) -> Result<(), String> {
    d.id = format!("{}-strict", p.def.id);
    let bytes = ka_app::kbarch::to_bytes(&d, registry).map_err(|e| e.message)?;
    std::fs::write(root.join(&p.dir).join(FILE), bytes).map_err(|e| e.to_string())
}
