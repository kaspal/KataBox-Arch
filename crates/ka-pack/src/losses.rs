//! `ka-pack losses` (1.1, ADR 0041): what the app's review measures about a design, for an
//! author who writes questions or looks for a strict-mode proof.

use std::fmt::Write as _;
use std::time::Instant;

use ka_core::{Design, Registry};
use ka_judge::losing::{Losses, no_balancer};

use crate::problems::ProblemDir;

pub fn read_design(path: &str, registry: &Registry) -> Result<Design, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("{path}: {e}"))?;
    ka_app::kbarch::parse(&bytes, registry).map_err(|e| format!("{path}: {}", e.message))
}

/// Every part's loss, one line each, and the time it took.
pub fn report(p: &ProblemDir, design: &Design, registry: &Registry) -> Result<String, String> {
    let begin = Instant::now();
    let go = || false;
    let l = Losses::new(&p.def, design, registry, &go)
        .map_err(|_| "stopped".to_owned())?
        .ok_or("the design doesn't run on this problem")?;
    let all = l
        .lose_each(&l.parts, &go)
        .map_err(|_| "stopped".to_owned())?;
    let took = begin.elapsed().as_millis();
    let may = l.may_fail();
    let mut out = format!(
        "{}: {} of {} survive (at most {:.1}% may fail{}), {} skipped, {took} ms\n",
        p.def.id,
        all.iter().filter(|a| a.survives).count(),
        all.len(),
        may.share * 100.0,
        may.lost
            .map_or(String::new(), |n| format!(", {n} messages lost")),
        l.skipped.len(),
    );
    for a in &all {
        let kind = design
            .nodes
            .iter()
            .find(|n| n.id == a.part)
            .map_or("", |n| n.kind.id());
        let _ = writeln!(
            out,
            "  {} {} ({kind}{}): {:.1}% fail, {:.1}% undone, {:.0} lost, p95 {:.0} -> {:.0} ms, {:?}{}",
            if a.survives { "ok  " } else { "DIES" },
            a.part,
            if a.copies > 1 {
                format!(", 1 of {}", a.copies)
            } else {
                String::new()
            },
            a.failed * 100.0,
            a.undone * 100.0,
            a.lost,
            a.calm_p95_ms,
            a.p95_ms,
            a.outcome,
            a.busier.as_ref().map_or(String::new(), |b| format!(
                ", {} {:.0}% -> {:.0}% busy",
                b.part,
                b.before * 100.0,
                b.after * 100.0
            )),
        );
    }
    for s in &l.skipped {
        let _ = writeln!(out, "  skip {} ({:?})", s.part, s.why);
    }
    if let Some(n) = no_balancer(design, registry, &p.def) {
        let _ = writeln!(
            out,
            "  ask  what spreads the traffic over {} ({} copies)?",
            n.servers.join(", "),
            n.copies
        );
    }
    Ok(out)
}
