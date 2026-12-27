//! `ka-pack validate --run`: judge each problem's reference design (Accepted on every test)
//! and naive design (fails at least one hidden test), with `ka-judge`.

use ka_core::Registry;
use ka_judge::{Judgement, Verdict, judge};

use crate::problems::ProblemDir;
use crate::{Issue, issue};

pub fn summary(j: &Judgement) -> String {
    j.tests
        .iter()
        .map(|t| {
            format!(
                "{}{}: {:?} (p95 {:.1} ms{}, errors {:.3}%, lost {:.0}, cost ${:.0}{})",
                t.id,
                if t.hidden { " [hidden]" } else { "" },
                t.verdict,
                t.p95_ms,
                if t.limits.p99_ms.is_some() {
                    format!(", p99 {:.1} ms", t.p99_ms)
                } else {
                    String::new()
                },
                t.error_rate * 100.0,
                t.lost,
                t.cost_month,
                if t.stale_rate > 0.0 {
                    format!(", stale {:.2}%", t.stale_rate * 100.0)
                } else {
                    String::new()
                }
            )
        })
        .collect::<Vec<_>>()
        .join("; ")
}

/// Judge one problem's two designs; returns the reference's judgement for reporting.
pub fn check_problem(p: &ProblemDir, registry: &Registry) -> (Vec<Issue>, Judgement, Judgement) {
    let mut issues = Vec::new();
    // The reference sets the cost bar, so it is judged against itself.
    let first = judge(&p.def, &p.reference, registry, 1.0);
    let reference = judge(&p.def, &p.reference, registry, first.cost_month);
    if reference.verdict != Verdict::Accepted {
        issues.push(issue(
            format!("{}/reference.kbarch", p.dir),
            format!("must be Accepted on every test: {}", summary(&reference)),
        ));
    }
    // S7 (M8): conflicts are counted exactly, so a test that limits them must run unsampled.
    for t in &p.def.tests {
        if p.def.pass_for(t).conflicts.is_none() {
            continue;
        }
        if let Ok(r) = ka_judge::run_test(&p.def, t, &p.reference, registry)
            && r.sample_factor < 1.0
        {
            issues.push(issue(
                format!("{}/problem.toml", p.dir),
                format!(
                    "test {}: a conflicts limit needs an unsampled run (sample {:.3}); raise sample_cap",
                    t.id, r.sample_factor
                ),
            ));
        }
    }
    // A p99 limit needs enough completions to be measured (review A4).
    for t in &p.def.tests {
        if p.def.pass_for(t).p99_ms.is_none() {
            continue;
        }
        if let Ok(r) = ka_judge::run_test(&p.def, t, &p.reference, registry)
            && !ka_judge::p99_judged(&r)
        {
            issues.push(issue(
                format!("{}/problem.toml", p.dir),
                format!(
                    "test {}: a p99 limit needs at least {} completed requests; the reference completes {:.0}",
                    t.id,
                    ka_core::scenario::P99_MIN_SAMPLES,
                    ka_judge::simulated_completions(&r)
                ),
            ));
        }
    }
    // M8.5: the challenge proof passes every test within the challenge's budget.
    if let Some(design) = &p.challenge {
        let ratio = p
            .challenge_ratio()
            .unwrap_or(crate::problems::CHALLENGE_DEFAULT);
        let file = format!("{}/challenge.kbarch", p.dir);
        if !(0.05..=crate::problems::CHALLENGE_MAX).contains(&ratio) {
            issues.push(issue(
                format!("{}/problem.toml", p.dir),
                format!(
                    "challenge_ratio {ratio} must be between 0.05 and {}",
                    crate::problems::CHALLENGE_MAX
                ),
            ));
        }
        let mut def = p.def.clone();
        def.nfr.budget_usd = (reference.cost_month * ratio * 100.0).round() / 100.0;
        let j = judge(&def, design, registry, reference.cost_month);
        if j.verdict != Verdict::Accepted {
            issues.push(issue(
                file,
                format!(
                    "must be Accepted on every test within ${:.0} ({:.0}% of the reference): {}",
                    def.nfr.budget_usd,
                    ratio * 100.0,
                    summary(&j)
                ),
            ));
        }
    }
    // 1.1: the strict-mode proof survives the loss of each part and passes the ordinary tests.
    if let Some(design) = &p.strict {
        let what = crate::strict::fails(p, design, registry);
        if !what.is_empty() {
            issues.push(issue(
                format!("{}/{}", p.dir, crate::strict::FILE),
                format!("doesn't pass strict mode: {what}"),
            ));
        }
    }
    // N4: every twist's reference passes every test of the twisted problem.
    for (tid, design) in &p.twist_refs {
        let Some(tw) = p.def.twists.iter().find(|t| &t.id == tid) else {
            continue;
        };
        let def = ka_core::twist::apply_twist(&p.def, tw);
        let first = judge(&def, design, registry, 1.0);
        let j = judge(&def, design, registry, first.cost_month);
        if j.verdict != Verdict::Accepted {
            issues.push(issue(
                format!("{}/twist-{tid}.kbarch", p.dir),
                format!(
                    "must be Accepted on every test of the twist: {}",
                    summary(&j)
                ),
            ));
        }
    }
    let naive = judge(&p.def, &p.naive, registry, reference.cost_month);
    if naive.verdict == Verdict::InvalidDesign {
        issues.push(issue(
            format!("{}/naive.kbarch", p.dir),
            format!("must be a valid design: {:?}", naive.lint),
        ));
    } else if !naive
        .tests
        .iter()
        .any(|t| t.hidden && t.verdict != Verdict::Accepted)
    {
        issues.push(issue(
            format!("{}/naive.kbarch", p.dir),
            format!("must fail at least one hidden test: {}", summary(&naive)),
        ));
    }
    (issues, reference, naive)
}

/// [`check_problem`] over every problem, printing nothing (packs, M6.4).
pub fn run_checks_quiet(problems: &[ProblemDir], registry: &Registry) -> Vec<Issue> {
    problems
        .iter()
        .flat_map(|p| check_problem(p, registry).0)
        .collect()
}

pub fn run_checks(problems: &[ProblemDir], registry: &Registry, verbose: bool) -> Vec<Issue> {
    let mut issues = Vec::new();
    for p in problems {
        let (mut found, reference, naive) = check_problem(p, registry);
        if verbose {
            println!("  reference: {}", summary(&reference));
            println!("  naive:     {}", summary(&naive));
        }
        println!(
            "{}: reference {:?} score {} (${:.0}); naive {:?} score {}",
            p.def.id,
            reference.verdict,
            reference.score.total,
            reference.cost_month,
            naive.verdict,
            naive.score.total
        );
        issues.append(&mut found);
    }
    issues
}
