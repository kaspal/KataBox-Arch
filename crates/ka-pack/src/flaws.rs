//! Find-the-flaw drills (M5.3): `content/flaws/<id>/`.
//!
//! - Structural: ids, EN/ES text, three hint tiers in both languages, the target test
//!   exists, a `normal` test exists, the kinds are real, both designs pass design validation.
//! - `--run` (`check_flaw`): `broken` fails its target test and passes `normal` (unless the
//!   flaw is about `normal` itself: one clear flaw, not a broken system; review A9), and is
//!   flagged when it fails more than two tests; `fixed` is Accepted on every test, which
//!   includes staying under budget.
//! - 1.1 "Which one?": of everything that can be picked, only the answer stops the design, and
//!   the fix survives losing it. The numbers on that page are measured here (`measure_which`).

use std::collections::BTreeSet;
use std::path::Path;

use ka_core::flaw::{FlawDef, FlawDoc, Said, Which, WhichMeasured};
use ka_core::{Design, Registry};
use ka_judge::Verdict;
use ka_judge::losing::{Loss, Losses};

use crate::problems::parse_hints;
use crate::{Issue, TODO_MARKER, issue};

#[derive(Debug, Clone)]
pub struct FlawDir {
    /// `flaws/<id>` (relative to the content root).
    pub dir: String,
    pub def: FlawDef,
    pub hints_en: Vec<String>,
    pub hints_es: Vec<String>,
    /// Empty in the drills made before 1.1.
    pub hints_pt: Vec<String>,
    pub broken: Design,
    pub fixed: Design,
}

pub fn load_flaws(root: &Path, registry: &Registry) -> Result<Vec<FlawDir>, Vec<Issue>> {
    let base = root.join("flaws");
    if !base.exists() {
        return Ok(Vec::new());
    }
    let mut dirs: Vec<_> = std::fs::read_dir(&base)
        .map_err(|e| vec![issue("flaws", e.to_string())])?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.is_dir())
        .collect();
    dirs.sort();
    let mut out = Vec::new();
    let mut issues = Vec::new();
    for d in dirs {
        let name = d.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        let rel = format!("flaws/{name}");
        let read = |f: &str| -> Result<String, Issue> {
            std::fs::read_to_string(d.join(f))
                .map_err(|e| issue(format!("{rel}/{f}"), e.to_string()))
        };
        let design = |f: &str| -> Result<Design, Issue> {
            let text = read(f)?;
            ka_app::kbarch::parse(text.as_bytes(), registry)
                .map_err(|e| issue(format!("{rel}/{f}"), e.message))
        };
        let def = read("flaw.toml").and_then(|t| {
            toml::from_str::<FlawDef>(&t)
                .map_err(|e| issue(format!("{rel}/flaw.toml"), e.to_string()))
        });
        let hints = |f: &str| -> Result<Vec<String>, Issue> {
            parse_hints(&read(f)?).map_err(|m| issue(format!("{rel}/{f}"), m))
        };
        match (
            def,
            hints("hints.md"),
            hints("hints.es.md"),
            if d.join("hints.pt.md").exists() {
                hints("hints.pt.md")
            } else {
                Ok(Vec::new())
            },
            design("broken.kbarch"),
            design("fixed.kbarch"),
        ) {
            (Ok(def), Ok(hints_en), Ok(hints_es), Ok(hints_pt), Ok(broken), Ok(fixed)) => {
                out.push(FlawDir {
                    dir: rel,
                    def,
                    hints_en,
                    hints_es,
                    hints_pt,
                    broken,
                    fixed,
                })
            }
            (a, b, c, pt, d2, e) => {
                issues.extend(a.err());
                issues.extend(b.err());
                issues.extend(c.err());
                issues.extend(pt.err());
                issues.extend(d2.err());
                issues.extend(e.err());
            }
        }
    }
    if issues.is_empty() {
        Ok(out)
    } else {
        Err(issues)
    }
}

pub fn validate_flaws(flaws: &[FlawDir], registry: &Registry) -> Vec<Issue> {
    let mut issues = Vec::new();
    let mut numbers = BTreeSet::new();
    for f in flaws {
        let d = &f.def;
        let file = format!("{}/flaw.toml", f.dir);
        let mut bad = |m: String| issues.push(issue(&file, m));
        if f.dir != format!("flaws/{}", d.id) {
            bad(format!("id `{}` differs from the folder", d.id));
        }
        if !numbers.insert(d.number) {
            bad(format!("number {} is used twice", d.number));
        }
        for m in crate::problems::loose_limits(&d.problem()) {
            bad(m);
        }
        for (name, text) in [
            ("title", &d.title),
            ("title_es", &d.title_es),
            ("story", &d.story),
            ("story_es", &d.story_es),
            ("symptom", &d.symptom),
            ("symptom_es", &d.symptom_es),
            ("explanation", &d.explanation),
            ("explanation_es", &d.explanation_es),
        ] {
            if text.trim().is_empty() || text.contains(TODO_MARKER) {
                bad(format!("`{name}` is empty or unfinished"));
            }
        }
        if d.kinds.is_empty() {
            bad("`kinds` names no component".into());
        }
        let tests = &d.scenario.tests;
        if !tests.iter().any(|t| t.id == d.target_test) {
            bad(format!("target test `{}` doesn't exist", d.target_test));
        }
        if !tests.iter().any(|t| t.id == "normal") {
            bad("needs a `normal` test".into());
        }
        let mut ids = BTreeSet::new();
        for t in tests {
            if !ids.insert(&t.id) {
                bad(format!("test `{}` is defined twice", t.id));
            }
            if t.name.trim().is_empty() || t.name_es.trim().is_empty() {
                bad(format!("test `{}` needs names in both languages", t.id));
            }
        }
        if f.hints_en.len() != 3 || f.hints_es.len() != 3 {
            bad("hints need three tiers in each language".into());
        }
        if let Some(w) = &d.which {
            for m in which_issues(f, w, registry) {
                bad(m);
            }
        }
        let problem = d.problem();
        for (which, design) in [("broken", &f.broken), ("fixed", &f.fixed)] {
            let lint = ka_judge::lint(&problem, design, registry);
            if !lint.is_empty() {
                issues.push(issue(
                    format!("{}/{which}.kbarch", f.dir),
                    format!("must be a valid design for the scenario: {lint:?}"),
                ));
            }
        }
    }
    issues
}

fn zone(d: &Design, id: &str) -> bool {
    d.groups.iter().any(|g| g.id == id)
}

/// What "Which one?" needs: its texts in every language, and a row for everything that can be
/// lost, each card or zone in one row only.
fn which_issues(f: &FlawDir, w: &Which, registry: &Registry) -> Vec<String> {
    let mut out = Vec::new();
    let d = &f.def;
    let mut text = |name: &str, s: &str| {
        if s.trim().is_empty() || s.contains(TODO_MARKER) {
            out.push(format!("`{name}` is empty or unfinished"));
        }
    };
    text("title_pt", &d.title_pt);
    text("story_pt", &d.story_pt);
    text("symptom_pt", &d.symptom_pt);
    text("explanation_pt", &d.explanation_pt);
    let mut said = |name: &str, s: &Said| {
        for (lang, t) in [("en", &s.en), ("es", &s.es), ("pt", &s.pt)] {
            text(&format!("which.{name}.{lang}"), t);
        }
    };
    said("headline", &w.headline);
    said("tip", &w.tip);
    said("mend", &w.mend);
    said("mended", &w.mended);
    for p in &w.parts {
        let id = p.ids.first().map_or("?", String::as_str);
        said(&format!("{id}.name"), &p.name);
        said(&format!("{id}.seen"), &p.seen);
        said(&format!("{id}.say"), &p.say);
    }
    if f.hints_pt.len() != 3 {
        out.push("hints.pt.md needs three tiers".into());
    }
    if w.part(&w.answer).is_none_or(|p| p.ids.len() != 1) {
        out.push(format!("the answer `{}` needs a row of its own", w.answer));
    }
    let mut seen = BTreeSet::new();
    for id in w.parts.iter().flat_map(|p| &p.ids) {
        if !f.broken.nodes.iter().any(|n| &n.id == id) && !zone(&f.broken, id) {
            out.push(format!(
                "`{id}` is no card and no zone of the broken design"
            ));
        }
        if !seen.insert(id) {
            out.push(format!("`{id}` is in two rows"));
        }
    }
    for n in &f.broken.nodes {
        let lost = ka_core::loss::losing(registry, n, 1.0);
        if !matches!(lost, ka_core::loss::Losing::LeftOut(_)) && !seen.contains(&n.id) {
            out.push(format!("`{}` can be lost, but has no row", n.id));
        }
    }
    if !f.fixed.nodes.iter().any(|n| n.id == w.answer) && !zone(&f.fixed, &w.answer) {
        out.push(format!("the fix no longer has `{}`", w.answer));
    }
    out
}

/// One part or zone of `design` gone, on the drill's normal day.
fn lose(losses: &Losses, design: &Design, id: &str) -> Result<Loss, String> {
    let stop = || false;
    let r = if zone(design, id) {
        losses.lose_zone(id, &stop)
    } else {
        let (_, copies) = losses
            .parts
            .iter()
            .find(|(p, _)| p == id)
            .ok_or_else(|| format!("`{id}` does nothing on a normal day"))?;
        losses.lose(id, *copies, &stop)
    };
    r.map_err(|_| "stopped".into())
}

/// Every row of "Which one?" measured, and what is wrong with them.
fn measure_which(
    f: &FlawDir,
    w: &Which,
    registry: &Registry,
) -> Result<(WhichMeasured, Vec<String>), String> {
    let problem = f.def.problem();
    let stop = || false;
    let runs = |d: &'_ Design| -> Result<(), String> {
        ka_judge::lint(&problem, d, registry)
            .is_empty()
            .then_some(())
            .ok_or_else(|| "the design can't run".into())
    };
    runs(&f.broken)?;
    runs(&f.fixed)?;
    let no = || "the design can't run".to_owned();
    let losses = Losses::new(&problem, &f.broken, registry, &stop)
        .map_err(|_| no())?
        .ok_or_else(no)?;
    let mended = Losses::new(&problem, &f.fixed, registry, &stop)
        .map_err(|_| no())?
        .ok_or_else(no)?;
    let mut wrong = Vec::new();
    let mut failed = Vec::new();
    for p in &w.parts {
        for (i, id) in p.ids.iter().enumerate() {
            let l = lose(&losses, &f.broken, id)?;
            if i == 0 {
                failed.push(l.failed);
            }
            if l.survives == (*id == w.answer) {
                wrong.push(format!(
                    "without `{id}` {:.1}% fail: {}",
                    l.failed * 100.0,
                    if l.survives {
                        "the answer must stop the design"
                    } else {
                        "only the answer may stop the design"
                    }
                ));
            }
        }
    }
    let after = lose(&mended, &f.fixed, &w.answer)?;
    if !after.survives {
        wrong.push(format!(
            "the fix without `{}` still fails {:.1}%",
            w.answer,
            after.failed * 100.0
        ));
    }
    let calm = losses.calm();
    Ok((
        WhichMeasured {
            at_s: losses.at_s(),
            failed,
            calm_failed: calm.error_rate,
            busiest: calm
                .nodes
                .iter()
                .filter(|n| n.kind != ka_core::ComponentKind::Client)
                .map(|n| n.utilisation)
                .fold(0.0, f64::max),
            cost: calm.cost_month,
            mended_failed: after.failed,
            mended_cost: mended.calm().cost_month,
        },
        wrong,
    ))
}

/// `--run`: the broken design shows its one flaw and the fix works. Returns issues and
/// warnings (printed, not failing).
pub fn check_flaw(f: &FlawDir, registry: &Registry) -> (Vec<Issue>, Vec<String>, Vec<String>) {
    let mut issues = Vec::new();
    let mut warnings = Vec::new();
    let problem = f.def.problem();
    let first = ka_judge::judge(&problem, &f.fixed, registry, 1.0);
    let fixed = ka_judge::judge(&problem, &f.fixed, registry, first.cost_month);
    if fixed.verdict != Verdict::Accepted {
        issues.push(issue(
            format!("{}/fixed.kbarch", f.dir),
            format!(
                "must be Accepted on every test: {}",
                crate::run::summary(&fixed)
            ),
        ));
    }
    let broken = ka_judge::judge(&problem, &f.broken, registry, fixed.cost_month);
    let verdict_of = |id: &str| broken.tests.iter().find(|t| t.id == id).map(|t| t.verdict);
    if verdict_of(&f.def.target_test) == Some(Verdict::Accepted) {
        issues.push(issue(
            format!("{}/broken.kbarch", f.dir),
            format!(
                "must fail its target test `{}`: {}",
                f.def.target_test,
                crate::run::summary(&broken)
            ),
        ));
    }
    if f.def.target_test != "normal" && verdict_of("normal") != Some(Verdict::Accepted) {
        issues.push(issue(
            format!("{}/broken.kbarch", f.dir),
            format!(
                "must pass `normal` (one clear flaw, not a broken system): {}",
                crate::run::summary(&broken)
            ),
        ));
    }
    let failing = broken
        .tests
        .iter()
        .filter(|t| t.verdict != Verdict::Accepted)
        .count();
    if failing > 2 {
        warnings.push(format!(
            "{}: broken.kbarch fails {failing} tests; a drill reads best with one clear symptom",
            f.dir
        ));
    }
    let mut details = vec![
        format!("  fixed:  {}", crate::run::summary(&fixed)),
        format!("  broken: {}", crate::run::summary(&broken)),
    ];
    if let Some(w) = &f.def.which {
        let file = format!("{}/flaw.toml", f.dir);
        match measure_which(f, w, registry) {
            Ok((m, wrong)) => {
                issues.extend(wrong.into_iter().map(|m| issue(&file, m)));
                details.push(format!("  which:  {m:?}"));
            }
            Err(m) => issues.push(issue(&file, m)),
        }
    }
    (issues, warnings, details)
}

/// The stored drill: its definition, hints, both designs and the fix's cost on the first
/// test (the cost bar for the score).
pub fn flaw_doc(f: &FlawDir, registry: &Registry) -> Result<FlawDoc, String> {
    let problem = f.def.problem();
    let first = problem.tests.first().ok_or("no tests")?;
    let run = ka_judge::run_test(&problem, first, &f.fixed, registry).map_err(|e| e.to_string())?;
    let bytes = |d: &Design| -> Result<String, String> {
        String::from_utf8(ka_app::kbarch::to_bytes(d, registry).map_err(|e| e.message)?)
            .map_err(|e| e.to_string())
    };
    let which = match &f.def.which {
        Some(w) => Some(measure_which(f, w, registry)?.0),
        None => None,
    };
    Ok(FlawDoc {
        which,
        def: f.def.clone(),
        hints_en: f.hints_en.clone(),
        hints_es: f.hints_es.clone(),
        hints_pt: f.hints_pt.clone(),
        broken: bytes(&f.broken)?,
        fixed: bytes(&f.fixed)?,
        ref_cost: run.cost_month,
        ref_p95_ms: run.latency.p95_ms,
    })
}
