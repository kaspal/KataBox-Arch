//! The lesson recorder's file side (L0): write a recorded draft as `samples/<id>/` (a
//! `sample.toml` in the house style plus one `.kbarch` per snapshot), verify a written sample
//! the way `validate --run` does, and measure a step for the recorder's callout.
//!
//! The app calls these only in debug builds (the commands refuse in release); `ka-pack` itself
//! never needs them, but they live here, next to the format's checks.

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::path::Path;

use ka_core::lesson::{
    LessonCheck, LessonDraft, LessonExport, StepMeasure, valid_slug, valid_snapshot_name,
};
use ka_core::problem::ProblemDef;
use ka_core::story::{CalloutMetric, SampleDef, StepRun, StoryStep};
use ka_core::{Design, Registry};

use crate::problems::load_problems;
use crate::samples::{
    SampleDir, callout_checks, load_concepts, load_samples, load_stories_named, simulate_step,
    validate_concepts, validate_samples,
};

/// A TOML basic string.
fn q(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04X}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// A number the way the samples write it: `349`, `83.9`, `0.0105`.
fn n(v: f64) -> String {
    format!("{v}")
}

fn metric_name(m: CalloutMetric) -> &'static str {
    match m {
        CalloutMetric::P95Ms => "p95_ms",
        CalloutMetric::ErrorRate => "error_rate",
        CalloutMetric::ThroughputRps => "throughput_rps",
        CalloutMetric::CostMonth => "cost_month",
        CalloutMetric::Lost => "lost",
    }
}

fn run_line(r: &StepRun) -> String {
    let mut parts = Vec::new();
    if let Some(t) = &r.test {
        parts.push(format!("test = {}", q(t)));
    }
    if let Some(p) = &r.preset {
        parts.push(format!("preset = {}", q(p)));
    }
    if r.start_s != 0.0 {
        parts.push(format!("start_s = {}", n(r.start_s)));
    }
    if r.speed != 1.0 {
        parts.push(format!("speed = {}", n(r.speed)));
    }
    format!("run = {{ {} }}", parts.join(", "))
}

/// `sample.toml` in the house style of the hand-written samples: the header, then one
/// `[[step]]` per step with inline `run`, `callout` and `camera` tables.
pub fn sample_toml(def: &SampleDef) -> String {
    let mut s = String::new();
    let _ = writeln!(s, "id = {}", q(&def.id));
    let _ = writeln!(s, "number = {}", def.number);
    let _ = writeln!(s, "title = {}", q(&def.title));
    let _ = writeln!(s, "title_es = {}", q(&def.title_es));
    if let Some(v) = &def.title_pt {
        let _ = writeln!(s, "title_pt = {}", q(v));
    }
    let _ = writeln!(s, "summary = {}", q(&def.summary));
    let _ = writeln!(s, "summary_es = {}", q(&def.summary_es));
    if let Some(v) = &def.summary_pt {
        let _ = writeln!(s, "summary_pt = {}", q(v));
    }
    if let Some(p) = &def.problem {
        let _ = writeln!(s, "problem = {}", q(p));
    }
    if def.tour {
        let _ = writeln!(s, "tour = true");
    }
    for st in &def.steps {
        let _ = writeln!(s, "\n[[step]]");
        let _ = writeln!(s, "snapshot = {}", q(&st.snapshot));
        let _ = writeln!(s, "title = {}", q(&st.title));
        let _ = writeln!(s, "title_es = {}", q(&st.title_es));
        if let Some(v) = &st.title_pt {
            let _ = writeln!(s, "title_pt = {}", q(v));
        }
        let _ = writeln!(s, "caption = {}", q(&st.caption));
        let _ = writeln!(s, "caption_es = {}", q(&st.caption_es));
        if let Some(v) = &st.caption_pt {
            let _ = writeln!(s, "caption_pt = {}", q(v));
        }
        if !st.focus.is_empty() {
            let ids: Vec<String> = st.focus.iter().map(|f| q(f)).collect();
            let _ = writeln!(s, "focus = [{}]", ids.join(", "));
        }
        if let Some(c) = &st.camera {
            let _ = writeln!(
                s,
                "camera = {{ x = {}, y = {}, zoom = {} }}",
                n(c.x),
                n(c.y),
                n(c.zoom)
            );
        }
        if let Some(r) = &st.run {
            let _ = writeln!(s, "{}", run_line(r));
        }
        if let Some(c) = &st.callout {
            let mut parts = vec![format!("metric = {}", q(metric_name(c.metric)))];
            if let Some(b) = c.before {
                parts.push(format!("before = {}", n(b)));
            }
            parts.push(format!("after = {}", n(c.after)));
            if let Some(t) = c.target {
                parts.push(format!("target = {}", n(t)));
            }
            let _ = writeln!(s, "callout = {{ {} }}", parts.join(", "));
        }
    }
    for qq in &def.quiz {
        let list = |v: &[String]| v.iter().map(|o| q(o)).collect::<Vec<_>>().join(", ");
        let _ = writeln!(s, "\n[[quiz]]");
        let _ = writeln!(s, "q = {}", q(&qq.q));
        let _ = writeln!(s, "q_es = {}", q(&qq.q_es));
        if let Some(v) = &qq.q_pt {
            let _ = writeln!(s, "q_pt = {}", q(v));
        }
        let _ = writeln!(s, "options = [{}]", list(&qq.options));
        let _ = writeln!(s, "options_es = [{}]", list(&qq.options_es));
        if !qq.options_pt.is_empty() {
            let _ = writeln!(s, "options_pt = [{}]", list(&qq.options_pt));
        }
        let _ = writeln!(s, "answer = {}", qq.answer);
        let _ = writeln!(s, "why = {}", q(&qq.why));
        let _ = writeln!(s, "why_es = {}", q(&qq.why_es));
        if let Some(v) = &qq.why_pt {
            let _ = writeln!(s, "why_pt = {}", q(v));
        }
    }
    s
}

/// Two designs are one snapshot when they differ at most in where the view was.
fn same_snapshot(a: &Design, b: &Design) -> bool {
    let mut b = b.clone();
    b.viewport = a.viewport;
    *a == b
}

/// The sample a draft becomes, and its snapshots by file name (first use wins the viewport).
pub fn draft_to_sample(
    draft: &LessonDraft,
    registry: &Registry,
) -> Result<(SampleDef, BTreeMap<String, Design>), String> {
    if !valid_slug(&draft.id) {
        return Err(format!(
            "`{}` isn't a valid lesson id (lowercase letters, digits and dashes)",
            draft.id
        ));
    }
    if draft.steps.is_empty() {
        return Err("record at least one step".into());
    }
    let mut snapshots: BTreeMap<String, Design> = BTreeMap::new();
    let mut steps = Vec::new();
    for (i, st) in draft.steps.iter().enumerate() {
        let k = i + 1;
        if !valid_snapshot_name(&st.snapshot) {
            return Err(format!(
                "step {k}: `{}` isn't a valid snapshot name (like `naive.kbarch`)",
                st.snapshot
            ));
        }
        match snapshots.get(&st.snapshot) {
            Some(d) if !same_snapshot(d, &st.design) => {
                return Err(format!(
                    "step {k}: `{}` is already used by an earlier step with a different design; give this step another name",
                    st.snapshot
                ));
            }
            Some(_) => {}
            None => {
                let problems = ka_core::validate(&st.design, registry);
                if !problems.is_empty() {
                    return Err(format!("step {k}: the design isn't valid: {problems:?}"));
                }
                snapshots.insert(st.snapshot.clone(), st.design.clone());
            }
        }
        steps.push(StoryStep {
            snapshot: st.snapshot.clone(),
            title: st.title.clone(),
            title_es: st.title_es.clone(),
            title_pt: st.title_pt.clone(),
            caption: st.caption.clone(),
            caption_es: st.caption_es.clone(),
            caption_pt: st.caption_pt.clone(),
            focus: st.focus.clone(),
            camera: st.camera,
            run: st.run.clone(),
            callout: st.callout,
        });
    }
    let def = SampleDef {
        id: draft.id.clone(),
        number: draft.number,
        title: draft.title.clone(),
        title_es: draft.title_es.clone(),
        title_pt: draft.title_pt.clone(),
        summary: draft.summary.clone(),
        summary_es: draft.summary_es.clone(),
        summary_pt: draft.summary_pt.clone(),
        problem: draft.problem.clone(),
        tour: false,
        steps,
        quiz: draft.quiz.clone(),
    };
    Ok((def, snapshots))
}

/// Write a draft as `<content>/samples/<id>/`. `.kbarch` files in that folder that no step
/// uses any more are removed (the folder holds one sample); nothing outside it is touched.
pub fn export_lesson(
    content: &Path,
    draft: &LessonDraft,
    registry: &Registry,
) -> Result<LessonExport, String> {
    export_story(content, "samples", draft, registry)
}

/// `export_lesson` into `samples/` or `concepts/`.
pub fn export_story(
    content: &Path,
    folder: &str,
    draft: &LessonDraft,
    registry: &Registry,
) -> Result<LessonExport, String> {
    let (def, snapshots) = draft_to_sample(draft, registry)?;
    let rel = format!("{folder}/{}", def.id);
    let dir = content.join(folder).join(&def.id);
    std::fs::create_dir_all(&dir).map_err(|e| format!("{rel}: {e}"))?;
    let mut files = Vec::new();
    for (name, d) in &snapshots {
        let bytes = ka_app::kbarch::to_bytes(d, registry).map_err(|e| e.message)?;
        std::fs::write(dir.join(name), bytes).map_err(|e| format!("{rel}/{name}: {e}"))?;
        files.push(format!("{rel}/{name}"));
    }
    std::fs::write(dir.join("sample.toml"), sample_toml(&def))
        .map_err(|e| format!("{rel}/sample.toml: {e}"))?;
    files.push(format!("{rel}/sample.toml"));
    for e in std::fs::read_dir(&dir)
        .map_err(|e| format!("{rel}: {e}"))?
        .flatten()
    {
        let name = e.file_name().to_string_lossy().into_owned();
        if name.ends_with(".kbarch") && !snapshots.contains_key(&name) {
            std::fs::remove_file(e.path()).map_err(|e| format!("{rel}/{name}: {e}"))?;
        }
    }
    Ok(LessonExport { dir: rel, files })
}

/// `validate` and `validate --run` for one written sample: structural issues, then every
/// callout's written number against the simulator.
pub fn verify_lesson(content: &Path, id: &str, registry: &Registry) -> Result<LessonCheck, String> {
    if !valid_slug(id) {
        return Err(format!("`{id}` isn't a valid lesson id"));
    }
    let problems = load_problems(content, registry).map_err(|e| {
        e.iter()
            .map(|i| i.to_string())
            .collect::<Vec<_>>()
            .join("; ")
    })?;
    let samples = match load_samples(content, registry) {
        Ok(s) => s,
        Err(issues) => {
            let mine = format!("samples/{id}/");
            return Ok(LessonCheck {
                issues: issues
                    .iter()
                    .map(|i| i.to_string())
                    .filter(|i| i.contains(&mine))
                    .collect(),
                callouts: Vec::new(),
            });
        }
    };
    let Some(sample) = samples.iter().find(|s| s.def.id == id) else {
        return Err(format!("samples/{id} isn't in the content folder"));
    };
    let mut issues: Vec<String> = validate_samples(&samples, &problems, registry)
        .iter()
        .map(|i| i.to_string())
        .filter(|i| i.contains(&format!("samples/{id}/")))
        .collect();
    let (callouts, run_issues) = callout_checks(sample, &problems, registry, false);
    issues.extend(run_issues.iter().map(|i| i.to_string()));
    Ok(LessonCheck { issues, callouts })
}

/// Every callout metric for one step's run on a design, as `validate --run` measures it.
pub fn measure_step(
    design: &Design,
    run: &StepRun,
    problem: Option<&ProblemDef>,
    registry: &Registry,
) -> Result<StepMeasure, String> {
    let r = simulate_step(design, run, problem, registry)?;
    Ok(StepMeasure {
        p95_ms: r.latency.p95_ms,
        error_rate: r.error_rate,
        throughput_rps: r.throughput_rps,
        cost_month: r.cost_month,
        lost: r.lost,
    })
}

/// One callout with a target, on `n` seeds: how many land on the side of the target the
/// written number is on (the claim the lesson makes: "above the 100 ms target").
#[derive(Debug, Clone, PartialEq)]
pub struct SeedCheck {
    pub sample: String,
    pub step: u32,
    pub which: &'static str,
    pub metric: CalloutMetric,
    pub written: f64,
    pub target: f64,
    pub same_side: usize,
    pub n: usize,
    /// Simulated range over the seeds.
    pub min: f64,
    pub max: f64,
}

/// `ka-pack sample-seeds`: every callout with a target whose run is a problem test, on `n`
/// seeds (the problem id varied as `seeds` does). Preset runs use the Sandbox's fixed seed
/// and have no seed spread, so they are skipped.
pub fn seed_checks(
    content: &Path,
    folder: &str,
    only: Option<&[String]>,
    n: usize,
    registry: &Registry,
) -> Result<Vec<SeedCheck>, String> {
    let to_s = |e: Vec<crate::Issue>| {
        e.iter()
            .map(|i| i.to_string())
            .collect::<Vec<_>>()
            .join("; ")
    };
    let problems = load_problems(content, registry).map_err(to_s)?;
    let samples = some_samples(content, folder, only, registry).map_err(to_s)?;
    let mut out = Vec::new();
    for s in &samples {
        if only.is_some_and(|o| !o.contains(&s.def.id)) {
            continue;
        }
        let Some(p) = s
            .def
            .problem
            .as_ref()
            .and_then(|p| problems.iter().find(|x| &x.def.id == p))
        else {
            continue;
        };
        for (i, st) in s.def.steps.iter().enumerate() {
            let (Some(c), Some(run)) = (&st.callout, &st.run) else {
                continue;
            };
            let Some(target) = c.target else { continue };
            if run.test.is_none() {
                continue;
            }
            let mut pairs = vec![("after", st.snapshot.as_str(), c.after)];
            if let Some(b) = c.before {
                pairs.push(("before", s.def.steps[i - 1].snapshot.as_str(), b));
            }
            for (which, snap, written) in pairs {
                let design = &s.snapshots[snap];
                let above = written > target;
                let mut same = 0;
                let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
                for k in 0..n {
                    let mut def = p.def.clone();
                    if k > 0 {
                        def.id = format!("{}~{k}", p.def.id);
                    }
                    let r = simulate_step(design, run, Some(&def), registry)?;
                    let v = crate::samples::metric(&r, c.metric);
                    lo = lo.min(v);
                    hi = hi.max(v);
                    if (v > target) == above {
                        same += 1;
                    }
                }
                out.push(SeedCheck {
                    sample: s.def.id.clone(),
                    step: (i + 1) as u32,
                    which,
                    metric: c.metric,
                    written,
                    target,
                    same_side: same,
                    n,
                    min: lo,
                    max: hi,
                });
            }
        }
    }
    Ok(out)
}

/// The draft of an existing sample (to edit it in the recorder, or to check a round trip).
pub fn sample_to_draft(def: &SampleDef, snapshots: &BTreeMap<String, Design>) -> LessonDraft {
    LessonDraft {
        id: def.id.clone(),
        number: def.number,
        title: def.title.clone(),
        title_es: def.title_es.clone(),
        summary: def.summary.clone(),
        summary_es: def.summary_es.clone(),
        title_pt: def.title_pt.clone(),
        summary_pt: def.summary_pt.clone(),
        problem: def.problem.clone(),
        steps: def
            .steps
            .iter()
            .map(|st| ka_core::lesson::DraftStep {
                design: snapshots[&st.snapshot].clone(),
                snapshot: st.snapshot.clone(),
                title: st.title.clone(),
                title_es: st.title_es.clone(),
                title_pt: st.title_pt.clone(),
                caption: st.caption.clone(),
                caption_es: st.caption_es.clone(),
                caption_pt: st.caption_pt.clone(),
                focus: st.focus.clone(),
                camera: st.camera,
                run: st.run.clone(),
                callout: st.callout,
            })
            .collect(),
        quiz: def.quiz.clone(),
    }
}

fn some_samples(
    content: &Path,
    folder: &str,
    only: Option<&[String]>,
    registry: &Registry,
) -> Result<Vec<SampleDir>, Vec<crate::Issue>> {
    match only {
        Some(names) => load_stories_named(content, folder, registry, names),
        None if folder == "concepts" => load_concepts(content, registry),
        None => load_samples(content, registry),
    }
}

/// `ka-pack sample-check`: the structural checks and every callout, for the named samples
/// only. Returns one line per callout and the issues.
pub fn check_named(
    content: &Path,
    folder: &str,
    names: &[String],
    registry: &Registry,
) -> Result<(Vec<String>, Vec<String>), String> {
    let to_s = |e: Vec<crate::Issue>| {
        e.iter()
            .map(|i| i.to_string())
            .collect::<Vec<_>>()
            .join("; ")
    };
    let problems = load_problems(content, registry).map_err(to_s)?;
    let samples = match load_stories_named(content, folder, registry, names) {
        Ok(s) => s,
        Err(e) => return Ok((Vec::new(), e.iter().map(|i| i.to_string()).collect())),
    };
    let checked = if folder == "concepts" {
        validate_concepts(&samples, &problems, registry)
    } else {
        validate_samples(&samples, &problems, registry)
    };
    let mut issues: Vec<String> = checked.iter().map(|i| i.to_string()).collect();
    let mut lines = Vec::new();
    for s in &samples {
        let (checks, run_issues) = callout_checks(s, &problems, registry, false);
        for c in checks {
            lines.push(format!(
                "{} step {} {}: {:?} written {} measured {:.4} {}",
                s.def.id,
                c.step,
                c.which,
                c.metric,
                c.written,
                c.measured,
                if c.ok { "ok" } else { "OUTSIDE 15%" }
            ));
        }
        issues.extend(run_issues.iter().map(|i| i.to_string()));
    }
    Ok((lines, issues))
}

/// `ka-pack sample-format`: rewrite the named samples in the house style (sample.toml) and
/// canonical `.kbarch` (what the recorder's export writes).
pub fn format_named(
    content: &Path,
    folder: &str,
    names: &[String],
    registry: &Registry,
) -> Result<(), String> {
    let samples = load_stories_named(content, folder, registry, names).map_err(|e| {
        e.iter()
            .map(|i| i.to_string())
            .collect::<Vec<_>>()
            .join("; ")
    })?;
    for s in &samples {
        // Written from the definition itself (not through a draft), so fields the recorder
        // doesn't carry, such as `tour`, are kept.
        let dir = content.join(folder).join(&s.def.id);
        for (name, d) in &s.snapshots {
            let bytes = ka_app::kbarch::to_bytes(d, registry).map_err(|e| e.message)?;
            std::fs::write(dir.join(name), bytes).map_err(|e| format!("{}/{name}: {e}", s.dir))?;
        }
        std::fs::write(dir.join("sample.toml"), sample_toml(&s.def))
            .map_err(|e| format!("{}/sample.toml: {e}", s.dir))?;
    }
    Ok(())
}

/// `ka-pack sample-measure`: every step's run measured on its design and on the previous
/// step's design (each metric), the numbers an author writes captions and callouts from.
pub fn measure_samples(
    content: &Path,
    folder: &str,
    only: Option<&[String]>,
    registry: &Registry,
) -> Result<Vec<String>, String> {
    let to_s = |e: Vec<crate::Issue>| {
        e.iter()
            .map(|i| i.to_string())
            .collect::<Vec<_>>()
            .join("; ")
    };
    let problems = load_problems(content, registry).map_err(to_s)?;
    let samples = some_samples(content, folder, only, registry).map_err(to_s)?;
    let fmt = |m: &StepMeasure| {
        format!(
            "p95 {:.4} ms · errors {:.4} · {:.1} req/s · ${:.0}/mo · lost {:.0}",
            m.p95_ms, m.error_rate, m.throughput_rps, m.cost_month, m.lost
        )
    };
    let mut out = Vec::new();
    for s in &samples {
        if only.is_some_and(|o| !o.contains(&s.def.id)) {
            continue;
        }
        let problem = s
            .def
            .problem
            .as_ref()
            .and_then(|p| problems.iter().find(|x| &x.def.id == p))
            .map(|p| &p.def);
        for (i, st) in s.def.steps.iter().enumerate() {
            let Some(run) = &st.run else {
                out.push(format!("{} step {}: no run", s.def.id, i + 1));
                continue;
            };
            let what = run.test.as_deref().or(run.preset.as_deref()).unwrap_or("?");
            let m = measure_step(&s.snapshots[&st.snapshot], run, problem, registry)?;
            out.push(format!(
                "{} step {} [{what}] {}: {}",
                s.def.id,
                i + 1,
                st.snapshot,
                fmt(&m)
            ));
            if i > 0 {
                let prev = &s.def.steps[i - 1].snapshot;
                if prev != &st.snapshot {
                    let b = measure_step(&s.snapshots[prev], run, problem, registry)?;
                    out.push(format!("    before ({prev}): {}", fmt(&b)));
                }
            }
        }
    }
    Ok(out)
}

/// An existing sample in the content folder, as a draft.
pub fn load_draft(content: &Path, id: &str, registry: &Registry) -> Result<LessonDraft, String> {
    if !valid_slug(id) {
        return Err(format!("`{id}` isn't a valid lesson id"));
    }
    let samples = load_samples(content, registry).map_err(|e| {
        e.iter()
            .map(|i| i.to_string())
            .collect::<Vec<_>>()
            .join("; ")
    })?;
    let s = samples
        .iter()
        .find(|s| s.def.id == id)
        .ok_or(format!("samples/{id} isn't in the content folder"))?;
    Ok(sample_to_draft(&s.def, &s.snapshots))
}

/// Whether a callout number is close enough to the simulator's (the `validate --run` band).
pub fn callout_ok(m: CalloutMetric, written: f64, measured: f64) -> bool {
    crate::samples::close(m, written, measured)
}
