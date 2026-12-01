//! N7 game-day drills: `content/gamedays/<id>.toml` (ADR 0023).
//!
//! - Structural: ids, EN/ES text, the outage exists, the onset window fits the run, the
//!   mitigations' incidents exist, the solution names mitigations, the alerts watch kinds the
//!   outage's design has.
//! - `--run` (`check_drill`): on every seed, doing nothing leaves the drill broken (it never
//!   recovers and scores under 40), and the solution applied 10 s after the onset recovers
//!   it and scores 70 or more.

use std::collections::BTreeSet;
use std::path::Path;

use ka_core::Registry;
use ka_core::gameday::{AlertMetric, DrillAction, DrillDef, MitigationEffect, onset_s};
use ka_judge::gameday::{DrillDoc, run_drill};

use crate::outages::OutageDir;
use crate::{Issue, issue};

/// Seeds every drill is checked on.
pub const DRILL_SEEDS: u32 = 20;

#[derive(Debug, Clone)]
pub struct DrillFile {
    pub path: String,
    pub def: DrillDef,
}

pub fn load_gamedays(root: &Path) -> Result<Vec<DrillFile>, Vec<Issue>> {
    let base = root.join("gamedays");
    if !base.exists() {
        return Ok(Vec::new());
    }
    let mut files: Vec<_> = std::fs::read_dir(&base)
        .map_err(|e| vec![issue("gamedays", e.to_string())])?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().and_then(|x| x.to_str()) == Some("toml"))
        .collect();
    files.sort();
    let mut out = Vec::new();
    let mut issues = Vec::new();
    for f in files {
        let name = f
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default()
            .to_owned();
        let path = format!("gamedays/{name}");
        match std::fs::read_to_string(&f)
            .map_err(|e| e.to_string())
            .and_then(|t| toml::from_str::<DrillDef>(&t).map_err(|e| e.to_string()))
        {
            Ok(def) => {
                if format!("{}.toml", def.id) != name {
                    issues.push(issue(
                        &path,
                        format!("the id `{}` must match the file name", def.id),
                    ));
                }
                out.push(DrillFile { path, def });
            }
            Err(e) => issues.push(issue(&path, e)),
        }
    }
    if issues.is_empty() {
        Ok(out)
    } else {
        Err(issues)
    }
}

pub fn validate_gamedays(drills: &[DrillFile], outages: &[OutageDir]) -> Vec<Issue> {
    let mut issues = Vec::new();
    let mut numbers = BTreeSet::new();
    for f in drills {
        let d = &f.def;
        let mut bad = |m: String| issues.push(issue(&f.path, m));
        if !numbers.insert(d.number) {
            bad(format!("number {} is used twice", d.number));
        }
        for (what, t) in [
            ("title", &d.title),
            ("title_es", &d.title_es),
            ("brief", &d.brief),
            ("brief_es", &d.brief_es),
            ("runbook", &d.runbook),
            ("runbook_es", &d.runbook_es),
        ] {
            if t.trim().is_empty() || t.contains(crate::TODO_MARKER) {
                bad(format!("`{what}` is empty or a TODO"));
            }
        }
        let Some(o) = outages.iter().find(|o| o.def.id == d.outage) else {
            bad(format!("no outage `{}`", d.outage));
            continue;
        };
        if !(d.onset_from_s >= 5.0
            && d.onset_from_s <= d.onset_to_s
            && d.onset_to_s + 40.0 <= d.duration_s)
        {
            bad("the onset must fall between 5 s and 40 s before the end".into());
        }
        if d.incidents.is_empty() {
            bad("a drill needs at least one incident".into());
        }
        if !(0.0..0.5).contains(&d.recovered_below) {
            bad("`recovered_below` must be under 0.5".into());
        }
        let kinds: BTreeSet<_> = o.as_it_was.nodes.iter().map(|n| n.kind).collect();
        let mut ids = BTreeSet::new();
        for m in &d.mitigations {
            if !ids.insert(m.id.as_str()) {
                bad(format!("mitigation `{}` twice", m.id));
            }
            if m.name.trim().is_empty() || m.name_es.trim().is_empty() {
                bad(format!(
                    "mitigation `{}` needs names in both languages",
                    m.id
                ));
            }
            match &m.effect {
                MitigationEffect::End { incident, delay_s } => {
                    if *incident >= d.incidents.len() || *delay_s < 0.0 {
                        bad(format!(
                            "mitigation `{}` ends an incident that doesn't exist",
                            m.id
                        ));
                    }
                }
                MitigationEffect::Scale { kind, x, delay_s } => {
                    if !kinds.contains(kind) || *x <= 0.0 || *x > 10.0 || *delay_s < 0.0 {
                        bad(format!(
                            "mitigation `{}` scales a kind the design lacks, or by more than 10×",
                            m.id
                        ));
                    }
                }
                MitigationEffect::Shed { share, for_s } => {
                    if !(0.0..=0.9).contains(share) || for_s.is_some_and(|f| f < 5.0) {
                        bad(format!("mitigation `{}` sheds more than 90%", m.id));
                    }
                }
            }
        }
        if d.mitigations.len() < 3 {
            bad("offer at least three mitigations (some that don't help)".into());
        }
        if d.solution.is_empty() || d.solution.iter().any(|s| !ids.contains(s.as_str())) {
            bad("the solution must name mitigations of the drill".into());
        }
        if d.alerts.is_empty() {
            bad("a drill needs at least one alert".into());
        }
        for a in &d.alerts {
            if let AlertMetric::Busy { kind } | AlertMetric::Down { kind } = &a.metric
                && !kinds.contains(kind)
            {
                bad(format!("alert `{}` watches a kind the design lacks", a.id));
            }
        }
    }
    issues
}

/// The stored drill.
pub fn drill_doc(f: &DrillFile, outages: &[OutageDir]) -> Result<DrillDoc, String> {
    let o = outages
        .iter()
        .find(|o| o.def.id == f.def.outage)
        .ok_or("no outage")?;
    let problem = o.def.problem();
    Ok(DrillDoc {
        budget: problem.nfr.budget_usd,
        def: f.def.clone(),
        problem,
        design: o.as_it_was.clone(),
    })
}

/// The solution's actions on a seed: each mitigation 10 s after the onset.
pub fn solution_actions(d: &DrillDef, seed: u32) -> Vec<DrillAction> {
    let at = onset_s(d, u64::from(seed)) + 10.0;
    d.solution
        .iter()
        .map(|m| DrillAction {
            at_s: at,
            mitigation: m.clone(),
        })
        .collect()
}

/// `--run`: broken without action, fixed by the solution, on every seed.
pub fn check_drill(
    f: &DrillFile,
    outages: &[OutageDir],
    registry: &Registry,
    verbose: bool,
) -> (Vec<Issue>, Vec<String>) {
    let mut issues = Vec::new();
    let mut details = Vec::new();
    let doc = match drill_doc(f, outages) {
        Ok(d) => d,
        Err(e) => return (vec![issue(&f.path, e)], details),
    };
    let (mut broken, mut fixed) = (0, 0);
    let (mut worst_fixed, mut best_idle) = (u32::MAX, 0);
    for seed in 0..DRILL_SEEDS {
        match (
            run_drill(&doc, seed, &[], registry),
            run_drill(&doc, seed, &solution_actions(&f.def, seed), registry),
        ) {
            (Ok(idle), Ok(good)) => {
                if idle.score.mitigate_s.is_none() && idle.score.points < 40 {
                    broken += 1;
                }
                if good.score.mitigate_s.is_some() && good.score.points >= 70 {
                    fixed += 1;
                }
                worst_fixed = worst_fixed.min(good.score.points);
                best_idle = best_idle.max(idle.score.points);
                if verbose && seed == 0 {
                    details.push(format!(
                        "  seed 0: onset {:.0} s, idle {} pts ({:.1}% errors), solution {} pts (mitigated after {:?} s, {:.1}% errors), alerts {:?}",
                        idle.score.onset_s,
                        idle.score.points,
                        idle.score.error_share * 100.0,
                        good.score.points,
                        good.score.mitigate_s,
                        good.score.error_share * 100.0,
                        idle.alerts.iter().map(|a| (a.id.as_str(), a.at_s)).collect::<Vec<_>>()
                    ));
                }
                if seed == 0 && idle.alerts.is_empty() {
                    issues.push(issue(&f.path, "no alert fires when nothing is done"));
                }
            }
            (Err(e), _) | (_, Err(e)) => {
                issues.push(issue(&f.path, e.to_string()));
                break;
            }
        }
    }
    details.push(format!("  idle broken {broken}/{DRILL_SEEDS} (best {best_idle} pts), solution fixes {fixed}/{DRILL_SEEDS} (worst {worst_fixed} pts)"));
    if broken < DRILL_SEEDS {
        issues.push(issue(&f.path, format!("doing nothing must leave it broken on every seed: {broken}/{DRILL_SEEDS} (best idle score {best_idle})")));
    }
    if fixed < DRILL_SEEDS {
        issues.push(issue(&f.path, format!("the solution must recover it with 70+ points on every seed: {fixed}/{DRILL_SEEDS} (worst {worst_fixed})")));
    }
    (issues, details)
}
