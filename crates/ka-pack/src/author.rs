//! N5: the in-app editor's problems as ordinary problem folders. A draft is written to a
//! folder exactly as an author would by hand, then checked by the same code as `ka-pack
//! validate --run`, `seeds` and `challenge`, and packed as a `.kbpack` (ADR 0021).

use std::path::{Path, PathBuf};

use ka_core::author::{ProblemDraft, VerifyReport, VerifyTest};
use ka_core::{Design, Registry};

use crate::kbpack::PackHead;
use crate::problems::{load_problems, validate_problems};

fn design_text(d: &Design, registry: &Registry) -> Result<String, String> {
    String::from_utf8(ka_app::kbarch::to_bytes(d, registry).map_err(|e| e.message)?)
        .map_err(|e| e.to_string())
}

fn hints(h: &[String; 3]) -> String {
    h.iter()
        .enumerate()
        .map(|(i, t)| format!("## {}\n\n{}\n", i + 1, t.trim()))
        .collect::<Vec<_>>()
        .join("\n")
}

/// Write the draft as `root/problems/<id>/`. Missing designs are left out (the checks say so).
pub fn write_problem(
    draft: &ProblemDraft,
    root: &Path,
    registry: &Registry,
) -> Result<PathBuf, String> {
    let dir = root.join("problems").join(&draft.id);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let def = draft.to_def();
    let files: Vec<(&str, String)> = vec![
        (
            "problem.toml",
            toml::to_string(&def).map_err(|e| e.to_string())?,
        ),
        ("statement.md", draft.statement.clone()),
        ("statement.es.md", draft.statement_es.clone()),
        ("hints.md", hints(&draft.hints)),
        ("hints.es.md", hints(&draft.hints_es)),
        ("editorial.md", draft.editorial.clone()),
        ("editorial.es.md", draft.editorial_es.clone()),
    ];
    for (name, text) in files {
        std::fs::write(dir.join(name), text).map_err(|e| e.to_string())?;
    }
    for (name, design) in [
        ("reference.kbarch", &draft.reference),
        ("naive.kbarch", &draft.naive),
    ] {
        if let Some(d) = design {
            std::fs::write(dir.join(name), design_text(d, registry)?).map_err(|e| e.to_string())?;
        }
    }
    Ok(dir)
}

fn verdict_name(v: ka_judge::Verdict) -> String {
    serde_json::to_value(v)
        .ok()
        .and_then(|v| v.as_str().map(str::to_owned))
        .unwrap_or_default()
}

fn tests_of(j: &ka_judge::Judgement) -> Vec<VerifyTest> {
    j.tests
        .iter()
        .map(|t| VerifyTest {
            id: t.id.clone(),
            hidden: t.hidden,
            verdict: verdict_name(t.verdict),
            p95_ms: t.p95_ms,
            error_rate: t.error_rate,
            cost_month: t.cost_month,
        })
        .collect()
}

/// Check a draft like any problem: structure and both languages, the judged rule (reference
/// Accepted on every test, naive failing a hidden one), `seeds` seeds, and the half-cost
/// search. `work` is a scratch folder (emptied first).
pub fn verify(draft: &ProblemDraft, work: &Path, registry: &Registry, seeds: u32) -> VerifyReport {
    let mut report = VerifyReport {
        issues: Vec::new(),
        reference: Vec::new(),
        naive: Vec::new(),
        reference_cost: 0.0,
        reference_seeds: 0,
        naive_seeds: 0,
        seeds_total: seeds,
        challenge_ratio: None,
    };
    if draft.reference.is_none() {
        report.issues.push(
            "The reference design is missing: open it on the canvas and save it as the reference."
                .into(),
        );
    }
    if draft.naive.is_none() {
        report.issues.push(
            "The naive design is missing: save the obvious first design as the naive one.".into(),
        );
    }
    let _ = std::fs::remove_dir_all(work);
    if let Err(e) = write_problem(draft, work, registry) {
        report.issues.push(e);
        return report;
    }
    if !report.issues.is_empty() {
        return report;
    }
    let problems = match load_problems(work, registry) {
        Ok(p) => p,
        Err(issues) => {
            report.issues.extend(issues.iter().map(|i| i.to_string()));
            return report;
        }
    };
    report.issues.extend(
        validate_problems(&problems, registry)
            .iter()
            .map(|i| i.to_string()),
    );
    let Some(p) = problems.first() else {
        report.issues.push("the problem didn't load".into());
        return report;
    };
    let (found, reference, naive) = crate::run::check_problem(p, registry);
    report.issues.extend(found.iter().map(|i| i.to_string()));
    report.reference = tests_of(&reference);
    report.naive = tests_of(&naive);
    report.reference_cost = reference.cost_month;
    for k in 0..seeds {
        let mut def = p.def.clone();
        if k > 0 {
            def.id = format!("{}~{k}", p.def.id);
        }
        let first = ka_judge::judge(&def, &p.reference, registry, 1.0);
        let r = ka_judge::judge(&def, &p.reference, registry, first.cost_month);
        let nv = ka_judge::judge(&def, &p.naive, registry, first.cost_month);
        if r.verdict == ka_judge::Verdict::Accepted {
            report.reference_seeds += 1;
        }
        if nv
            .tests
            .iter()
            .any(|t| t.hidden && t.verdict != ka_judge::Verdict::Accepted)
        {
            report.naive_seeds += 1;
        }
    }
    if report.reference_seeds < seeds {
        report.issues.push(format!(
            "The reference passes every test on only {} of {seeds} seeds: give it more headroom.",
            report.reference_seeds
        ));
    }
    if report.naive_seeds < seeds {
        report.issues.push(format!(
            "The naive design fails a hidden test on only {} of {seeds} seeds: make the hidden test sharper.",
            report.naive_seeds
        ));
    }
    if report.issues.is_empty() {
        report.challenge_ratio = crate::challenge::search(p, registry, 200).and_then(|f| f.ratio());
    }
    report
}

/// Write the drafts as a `.kbpack` at `out` (after checking each again). Returns its SHA-256.
pub fn pack(
    drafts: &[ProblemDraft],
    head: &PackHead,
    work: &Path,
    out: &Path,
    registry: &Registry,
) -> Result<String, String> {
    let _ = std::fs::remove_dir_all(work);
    let mut dirs = Vec::new();
    for d in drafts {
        dirs.push(write_problem(d, work, registry)?);
    }
    let problems = load_problems(work, registry).map_err(|i| {
        i.iter()
            .map(|x| x.to_string())
            .collect::<Vec<_>>()
            .join("; ")
    })?;
    let mut issues: Vec<String> = validate_problems(&problems, registry)
        .iter()
        .map(|i| i.to_string())
        .collect();
    issues.extend(
        crate::run::run_checks_quiet(&problems, registry)
            .iter()
            .map(|i| i.to_string()),
    );
    if !issues.is_empty() {
        return Err(issues.join("; "));
    }
    crate::kbpack::write_pack(&dirs, head, out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_empty_draft_says_what_is_missing() {
        let r = ka_core::registry();
        let work = std::env::temp_dir().join(format!("ka-author-{}", std::process::id()));
        let report = verify(&ProblemDraft::new("my-problem"), &work, &r, 2);
        assert!(
            report
                .issues
                .iter()
                .any(|i| i.contains("reference design is missing"))
        );
        assert!(
            report
                .issues
                .iter()
                .any(|i| i.contains("naive design is missing"))
        );
        // The folder is written the way an author writes one by hand.
        let dir = work.join("problems").join("my-problem");
        assert!(dir.join("problem.toml").exists() && dir.join("hints.es.md").exists());
        let hints = std::fs::read_to_string(dir.join("hints.md")).unwrap();
        assert!(hints.starts_with("## 1") && hints.contains("## 3"));
        let _ = std::fs::remove_dir_all(&work);
    }
}
