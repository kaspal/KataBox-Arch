//! Problem folders: `content/problems/<id>/` with
//! `problem.toml`, `statement.md`, `statement.es.md`, `hints.md`, `hints.es.md`,
//! `editorial.md`, `editorial.es.md`, `reference.kbarch` and `naive.kbarch`.

use std::collections::BTreeSet;
use std::path::Path;

use ka_core::problem::ProblemDef;
use ka_core::{Design, Registry};

use crate::{Issue, TODO_MARKER, issue};

/// ADR 0026: the Brazilian Portuguese twins, optional (English shows where one is missing;
/// `ka-pack coverage` lists them).
pub const PT_FILES: [&str; 3] = ["statement.pt.md", "hints.pt.md", "editorial.pt.md"];

pub const FILES: [&str; 9] = [
    "problem.toml",
    "statement.md",
    "statement.es.md",
    "hints.md",
    "hints.es.md",
    "editorial.md",
    "editorial.es.md",
    "reference.kbarch",
    "naive.kbarch",
];

#[derive(Debug, Clone)]
pub struct ProblemDir {
    /// `problems/<id>` (relative to the content root).
    pub dir: String,
    pub def: ProblemDef,
    pub statement_en: String,
    pub statement_es: String,
    pub hints_en: Vec<String>,
    pub hints_es: Vec<String>,
    pub editorial_en: String,
    pub editorial_es: String,
    /// ADR 0026: empty when the problem has no Portuguese twin yet.
    pub statement_pt: String,
    pub hints_pt: Vec<String>,
    pub editorial_pt: String,
    pub reference: Design,
    pub naive: Design,
    /// M8.5: the "same SLO, half the cost" proof, when the problem has a challenge.
    pub challenge: Option<Design>,
    /// 1.1: what a reviewer would ask (`review.toml`), with the answers.
    pub asks: Option<ka_core::asks::AskFile>,
    /// 1.1: the proof that strict mode can be passed (ADR 0041). Never shown to anyone.
    pub strict: Option<Design>,
    /// N4: each twist's reference design (`twist-<id>.kbarch`), in `def.twists` order.
    pub twist_refs: Vec<(String, Design)>,
    /// Every file's text, for the unfinished-template check.
    texts: Vec<(String, String)>,
}

impl ProblemDir {
    /// An outage replay seen as a problem for `try` and `challenge`: the fix is the
    /// reference, the design as it was is the naive one.
    pub fn from_outage(o: &crate::outages::OutageDir) -> ProblemDir {
        ProblemDir {
            dir: o.dir.clone(),
            def: o.def.problem(),
            statement_en: String::new(),
            statement_es: String::new(),
            statement_pt: String::new(),
            hints_pt: Vec::new(),
            editorial_pt: String::new(),
            hints_en: o.hints_en.clone(),
            hints_es: o.hints_es.clone(),
            editorial_en: String::new(),
            editorial_es: String::new(),
            reference: o.fixed.clone(),
            naive: o.as_it_was.clone(),
            challenge: None,
            asks: None,
            strict: None,
            twist_refs: Vec::new(),
            texts: Vec::new(),
        }
    }
}

/// M8.5: the challenge's budget as a share of the reference's cost (0.5 unless the problem
/// proves a higher one), and the share above which there is no challenge (review ★17).
pub const CHALLENGE_DEFAULT: f64 = 0.5;
pub const CHALLENGE_MAX: f64 = 0.80;

impl ProblemDir {
    pub fn challenge_ratio(&self) -> Option<f64> {
        self.challenge
            .as_ref()
            .map(|_| self.def.challenge_ratio.unwrap_or(CHALLENGE_DEFAULT))
    }
}

/// `## 1`, `## 2`, `## 3` sections, in order.
pub fn parse_hints(md: &str) -> Result<Vec<String>, String> {
    let mut tiers: Vec<(u32, String)> = Vec::new();
    for line in md.lines() {
        if let Some(n) = line.trim().strip_prefix("## ") {
            let n: u32 = n
                .trim()
                .parse()
                .map_err(|_| format!("hint headings are `## 1` to `## 3`, found {line:?}"))?;
            tiers.push((n, String::new()));
        } else if let Some((_, body)) = tiers.last_mut() {
            body.push_str(line);
            body.push('\n');
        } else if !line.trim().is_empty() {
            return Err("text before the first `## 1`".into());
        }
    }
    let numbers: Vec<u32> = tiers.iter().map(|(n, _)| *n).collect();
    if numbers != [1, 2, 3] {
        return Err(format!(
            "three tiers `## 1`, `## 2`, `## 3` expected, found {numbers:?}"
        ));
    }
    tiers
        .into_iter()
        .map(|(n, b)| {
            let b = b.trim().to_owned();
            if b.is_empty() {
                Err(format!("hint {n} is empty"))
            } else {
                Ok(b)
            }
        })
        .collect()
}

fn sections(md: &str) -> usize {
    md.lines().filter(|l| l.starts_with("## ")).count()
}

/// Read every problem folder under `root/problems`. Missing or unreadable files are issues.
pub fn load_problems(root: &Path, registry: &Registry) -> Result<Vec<ProblemDir>, Vec<Issue>> {
    load_problems_only(root, registry, None)
}

/// S7 (0.5.0): `load_problems`, reading only the folders named in `only` (a problem's folder
/// is its id). Authoring commands that judge a few problems (`seeds`, `try`, `challenge`)
/// no longer parse the other 169, nor stop on a draft elsewhere that doesn't load yet.
pub fn load_problems_only(
    root: &Path,
    registry: &Registry,
    only: Option<&[String]>,
) -> Result<Vec<ProblemDir>, Vec<Issue>> {
    let base = root.join("problems");
    if !base.exists() {
        return Ok(Vec::new());
    }
    let mut dirs: Vec<_> = std::fs::read_dir(&base)
        .map_err(|e| vec![issue("problems", e.to_string())])?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_dir())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|name| only.is_none_or(|o| o.iter().any(|x| x == name)))
        .collect();
    dirs.sort();
    let mut out = Vec::new();
    let mut issues = Vec::new();
    for name in dirs {
        match load_one(&base.join(&name), &format!("problems/{name}"), registry) {
            Ok(p) => out.push(p),
            Err(mut e) => issues.append(&mut e),
        }
    }
    if issues.is_empty() {
        Ok(out)
    } else {
        Err(issues)
    }
}

fn load_one(dir: &Path, rel: &str, registry: &Registry) -> Result<ProblemDir, Vec<Issue>> {
    let mut issues = Vec::new();
    let mut texts = Vec::new();
    for f in FILES {
        match std::fs::read_to_string(dir.join(f)) {
            Ok(t) => texts.push((format!("{rel}/{f}"), t)),
            Err(e) => issues.push(issue(
                format!("{rel}/{f}"),
                format!("missing or unreadable: {e}"),
            )),
        }
    }
    for f in PT_FILES.iter().chain(&[ASKS_FILE]) {
        if let Ok(t) = std::fs::read_to_string(dir.join(f)) {
            texts.push((format!("{rel}/{f}"), t));
        }
    }
    if !issues.is_empty() {
        return Err(issues);
    }
    let text = |f: &str| {
        texts
            .iter()
            .find(|(p, _)| p.ends_with(&format!("/{f}")))
            .map(|(_, t)| t.clone())
            .unwrap_or_default()
    };
    let mut def: ProblemDef = toml::from_str(&text("problem.toml"))
        .map_err(|e| vec![issue(format!("{rel}/problem.toml"), e.to_string())])?;
    // N4: twists, each with its reference design.
    let mut twist_refs = Vec::new();
    if let Ok(t) = std::fs::read_to_string(dir.join("twists.toml")) {
        let file: ka_core::twist::TwistFile = toml::from_str(&t)
            .map_err(|e| vec![issue(format!("{rel}/twists.toml"), e.to_string())])?;
        for tw in &file.twist {
            let f = format!("twist-{}.kbarch", tw.id);
            let d = std::fs::read_to_string(dir.join(&f)).map_err(|e| {
                vec![issue(
                    format!("{rel}/{f}"),
                    format!("missing or unreadable: {e}"),
                )]
            })?;
            let d = ka_app::kbarch::parse(d.as_bytes(), registry).map_err(|e| {
                vec![issue(
                    format!("{rel}/{f}"),
                    format!("{:?}: {}", e.code, e.message),
                )]
            })?;
            twist_refs.push((tw.id.clone(), d));
        }
        def.twists = file.twist;
    }
    let asks = match text(ASKS_FILE) {
        t if t.is_empty() => None,
        t => Some(
            toml::from_str(&t)
                .map_err(|e| vec![issue(format!("{rel}/{ASKS_FILE}"), e.to_string())])?,
        ),
    };
    let hints = |f: &str| parse_hints(&text(f)).map_err(|m| issue(format!("{rel}/{f}"), m));
    let design = |f: &str| {
        ka_app::kbarch::parse(text(f).as_bytes(), registry)
            .map_err(|e| issue(format!("{rel}/{f}"), format!("{:?}: {}", e.code, e.message)))
    };
    let hints_pt = if text("hints.pt.md").trim().is_empty() {
        Ok(Vec::new())
    } else {
        hints("hints.pt.md")
    };
    if let Err(e) = &hints_pt {
        issues.push(e.clone());
    }
    let (hints_en, hints_es, reference, naive) = (
        hints("hints.md"),
        hints("hints.es.md"),
        design("reference.kbarch"),
        design("naive.kbarch"),
    );
    for r in [&hints_en.as_ref().err(), &hints_es.as_ref().err()]
        .into_iter()
        .flatten()
    {
        issues.push((*r).clone());
    }
    for r in [&reference.as_ref().err(), &naive.as_ref().err()]
        .into_iter()
        .flatten()
    {
        issues.push((*r).clone());
    }
    if !issues.is_empty() {
        return Err(issues);
    }
    let proof = |file: &str| match std::fs::read_to_string(dir.join(file)) {
        Ok(t) => ka_app::kbarch::parse(t.as_bytes(), registry)
            .map(Some)
            .map_err(|e| {
                vec![issue(
                    format!("{rel}/{file}"),
                    format!("{:?}: {}", e.code, e.message),
                )]
            }),
        Err(_) => Ok(None),
    };
    let (challenge, strict) = (proof("challenge.kbarch")?, proof(crate::strict::FILE)?);
    Ok(ProblemDir {
        challenge,
        asks,
        strict,
        twist_refs,
        dir: rel.into(),
        statement_en: text("statement.md"),
        statement_es: text("statement.es.md"),
        editorial_en: text("editorial.md"),
        editorial_es: text("editorial.es.md"),
        statement_pt: text("statement.pt.md"),
        editorial_pt: text("editorial.pt.md"),
        hints_pt: hints_pt.unwrap_or_default(),
        hints_en: hints_en.unwrap_or_default(),
        hints_es: hints_es.unwrap_or_default(),
        reference: reference.expect("checked"),
        naive: naive.expect("checked"),
        def,
        texts,
    })
}

/// Structural checks (no judging): ids, EN/ES parity, routes, designs, templates.
/// H7: Set 2 problems that keep a `compute|datastore:object` step (their naive designs
/// serve files from the App Servers; changing the route would invalidate them).
const OBJECT_OR_COMPUTE_OK: &[&str] = &["flash-sale", "static-site-cdn", "video-streaming"];

/// N4: a problem's twists: two or three, kebab-case ids, titles and briefs in both languages,
/// positive multipliers, and something that actually changes.
fn validate_twists(p: &ProblemDir) -> Vec<Issue> {
    let mut issues = Vec::new();
    let file = format!("{}/twists.toml", p.dir);
    let tw = &p.def.twists;
    if tw.is_empty() {
        return issues;
    }
    if !(2..=3).contains(&tw.len()) {
        issues.push(issue(
            &file,
            format!("{} twists (two or three expected)", tw.len()),
        ));
    }
    let mut seen = BTreeSet::new();
    for t in tw {
        let mut bad = |m: String| issues.push(issue(&file, format!("`{}`: {m}", t.id)));
        let kebab = !t.id.is_empty()
            && t.id
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        if !kebab || !seen.insert(t.id.clone()) {
            bad("ids are kebab-case and unique".into());
        }
        for (name, text) in [
            ("title", &t.title),
            ("title_es", &t.title_es),
            ("brief", &t.brief),
            ("brief_es", &t.brief_es),
        ] {
            if text.trim().is_empty() {
                bad(format!("`{name}` is empty"));
            }
        }
        if !(t.traffic_x > 0.0 && t.budget_x > 0.0) {
            bad("multipliers must be positive".into());
        }
        let changes = t.traffic_x != 1.0
            || t.budget_x != 1.0
            || !t.chaos.is_empty()
            || t.residency.is_some()
            || !t.tests.is_empty()
            || t.pass.is_some();
        if !changes {
            bad("changes nothing".into());
        }
    }
    issues
}

/// 1.1: the questions a reviewer would ask, with their answers (ADR 0041).
pub const ASKS_FILE: &str = "review.toml";

/// 1.1: a problem's questions: complete, short, in three languages, pointing at parts the
/// reference has; and no question asked by two problems.
fn validate_asks(problems: &[ProblemDir]) -> Vec<Issue> {
    let mut issues = Vec::new();
    let mut seen: std::collections::BTreeMap<String, &str> = Default::default();
    let words = |s: &str| {
        s.to_lowercase()
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| !w.is_empty())
            .collect::<Vec<_>>()
            .join(" ")
    };
    for p in problems {
        let Some(f) = &p.asks else { continue };
        let file = format!("{}/{ASKS_FILE}", p.dir);
        issues.extend(f.issues().into_iter().map(|m| issue(&file, m)));
        for q in &f.questions {
            for l in &q.labels {
                let there =
                    p.reference.nodes.iter().any(|n| {
                        l.kind.is_some_and(|k| n.kind == k) || l.id.as_ref() == Some(&n.id)
                    });
                if !there {
                    let at = l
                        .kind
                        .map(|k| k.id().to_owned())
                        .or_else(|| l.id.clone())
                        .unwrap_or_default();
                    issues.push(issue(
                        &file,
                        format!("`{}`: no {at:?} in the reference for a label", q.id),
                    ));
                }
            }
            for ask in [&q.en.ask, &q.es.ask, &q.pt.ask] {
                if let Some(other) = seen.insert(words(ask), &p.dir)
                    && other != p.dir
                {
                    issues.push(issue(
                        &file,
                        format!("`{}`: {other} asks the same: {ask:?}", q.id),
                    ));
                }
            }
        }
    }
    issues
}

/// The problems that have no `review.toml` yet.
pub fn without_asks(problems: &[ProblemDir]) -> Vec<&str> {
    problems
        .iter()
        .filter(|p| p.asks.is_none())
        .map(|p| p.def.id.as_str())
        .collect()
}

/// Since 1.1 every problem of the app has a reviewer's questions (ADR 0041). Packs may leave them out.
pub fn all_asked(problems: &[ProblemDir]) -> Vec<Issue> {
    without_asks(problems)
        .into_iter()
        .map(|id| {
            issue(
                format!("problems/{id}/review.toml"),
                "missing: a problem needs its own questions (docs/problem-authoring.md)",
            )
        })
        .collect()
}

pub fn validate_problems(problems: &[ProblemDir], registry: &Registry) -> Vec<Issue> {
    let mut issues = validate_asks(problems);
    for p in problems {
        issues.extend(validate_twists(p));
    }
    let mut numbers = BTreeSet::new();
    let mut ids = BTreeSet::new();
    for p in problems {
        let d = &p.def;
        let at = |f: &str| format!("{}/{f}", p.dir);
        let mut bad = |f: &str, m: String| issues.push(issue(at(f), m));
        let folder = p.dir.rsplit('/').next().unwrap_or_default();
        if d.id != folder {
            bad(
                "problem.toml",
                format!("id {:?} differs from the folder {folder:?}", d.id),
            );
        }
        if !ids.insert(d.id.clone()) {
            bad("problem.toml", format!("duplicate id {:?}", d.id));
        }
        if !numbers.insert((d.track, d.set, d.number)) {
            bad(
                "problem.toml",
                format!(
                    "{} set {} number {} is taken",
                    d.track.id(),
                    d.set,
                    d.number
                ),
            );
        }
        for (en, es, what) in [
            (&d.title, &d.title_es, "title"),
            (&d.teaches, &d.teaches_es, "teaches"),
        ] {
            if en.trim().is_empty() || es.trim().is_empty() {
                bad("problem.toml", format!("{what} needs English and Spanish"));
            }
        }
        // Zone chaos: `@primary`, or a Region/AZ of the reference (players can't be expected
        // to match other names, so `@primary` is the one to use; see problem-authoring.md).
        for t in &d.tests {
            for c in &t.chaos {
                let zone = match c {
                    ka_core::scenario::ChaosEvent::Partition { zone, .. }
                    | ka_core::scenario::ChaosEvent::Split { zone, .. } => zone,
                    _ => continue,
                };
                let known = zone == "@primary"
                    || zone == "@replica"
                    || p.reference
                        .groups
                        .iter()
                        .any(|g| &g.id == zone || &g.label == zone);
                if !known {
                    bad(
                        "problem.toml",
                        format!(
                            "test {}: zone {zone:?} is neither @primary, @replica nor a group of the reference",
                            t.id
                        ),
                    );
                }
            }
        }
        for m in loose_limits(d) {
            bad("problem.toml", m);
        }
        // Request types.
        let mut type_ids = BTreeSet::new();
        let mut share = 0.0;
        let mut requests = 0;
        for t in &d.request_types {
            if !type_ids.insert(t.id.as_str()) {
                bad("problem.toml", format!("request type {:?} twice", t.id));
            }
            // H7: a step that a compute card or an object store may answer lets a design
            // answer a file request with no storage at all (the challenge search found it).
            // Use `["edge?", "datastore:object"]`; three Set 2 problems keep the old form,
            // whose naive designs serve files from the App Servers' own disks.
            if !OBJECT_OR_COMPUTE_OK.contains(&d.id.as_str())
                && t.route.iter().any(|step| {
                    let alts: Vec<&str> = step.trim_end_matches('?').split('|').collect();
                    alts.contains(&"compute") && alts.contains(&"datastore:object")
                })
            {
                bad(
                    "problem.toml",
                    format!(
                        "request type {:?}: `compute|datastore:object` lets a design answer a file                          request with no storage; use [\"edge?\", \"datastore:object\"]",
                        t.id
                    ),
                );
            }
            // M8: connection and job types take no share of the request rate.
            if t.kind == ka_core::scenario::TypeKind::Request {
                share += t.share;
                requests += 1;
            } else if t.share != 0.0 {
                bad(
                    "problem.toml",
                    format!(
                        "request type {:?} is a {:?} type: its share must be 0",
                        t.id, t.kind
                    ),
                );
            }
            if t.name.is_some() != t.name_es.is_some() {
                bad(
                    "problem.toml",
                    format!("request type {:?}: name needs both languages", t.id),
                );
            }
            for step in &t.route {
                if let Some(name) = step
                    .trim_end_matches('?')
                    .split('|')
                    .find_map(|a| a.strip_prefix("external:"))
                    && !d.externals.iter().any(|x| x.name == name)
                {
                    bad(
                        "problem.toml",
                        format!(
                            "request type {:?} calls external {name:?}, which isn't declared",
                            t.id
                        ),
                    );
                }
            }
        }
        if d.request_types.is_empty() {
            bad("problem.toml", "no request types".into());
        } else if requests > 0 && (share - 1.0).abs() > 1e-6 {
            bad(
                "problem.toml",
                format!("request type shares add up to {share}, not 1"),
            );
        }
        // Tests.
        let mut test_ids = BTreeSet::new();
        for t in &d.tests {
            if !test_ids.insert(t.id.as_str()) {
                bad("problem.toml", format!("test {:?} twice", t.id));
            }
            if t.name.trim().is_empty() || t.name_es.trim().is_empty() {
                bad(
                    "problem.toml",
                    format!("test {:?} needs English and Spanish names", t.id),
                );
            }
            for m in t.type_multipliers.keys() {
                if !type_ids.contains(m.as_str()) {
                    bad(
                        "problem.toml",
                        format!("test {:?} multiplies unknown request type {m:?}", t.id),
                    );
                }
            }
        }
        if !d.tests.iter().any(|t| t.hidden) {
            bad("problem.toml", "needs at least one hidden test".into());
        }
        if !d.tests.iter().any(|t| !t.hidden) {
            bad("problem.toml", "needs at least one visible test".into());
        }
        // ADR 0026: a Portuguese twin, where there is one, has the English's sections and hints.
        for (en, pt, f) in [
            (&p.statement_en, &p.statement_pt, "statement.pt.md"),
            (&p.editorial_en, &p.editorial_pt, "editorial.pt.md"),
        ] {
            if !pt.trim().is_empty() && sections(en) != sections(pt) {
                bad(
                    f,
                    format!(
                        "{} sections, the English has {}",
                        sections(pt),
                        sections(en)
                    ),
                );
            }
        }
        if !p.hints_pt.is_empty() && p.hints_pt.len() != p.hints_en.len() {
            bad(
                "hints.pt.md",
                format!(
                    "{} hints, the English has {}",
                    p.hints_pt.len(),
                    p.hints_en.len()
                ),
            );
        }
        // EN/ES parity of the prose.
        for (en, es, f) in [
            (&p.statement_en, &p.statement_es, "statement.es.md"),
            (&p.editorial_en, &p.editorial_es, "editorial.es.md"),
        ] {
            if es.trim().is_empty() || en.trim().is_empty() {
                bad(f, "empty".into());
            } else if sections(en) != sections(es) {
                bad(
                    f,
                    format!(
                        "{} sections, the English has {}",
                        sections(es),
                        sections(en)
                    ),
                );
            }
        }
        // Designs: valid, and every request type has a path through the reference and the
        // naive design (the naive one fails a hidden test, never the lint).
        for (design, f) in [
            (&p.reference, "reference.kbarch"),
            (&p.naive, "naive.kbarch"),
        ] {
            if let Some(i) = ka_core::validate(design, registry).first() {
                bad(f, format!("invalid design: {i:?}"));
                continue;
            }
            if let Some(t) = d.tests.first()
                && let Err(e) = ka_sim::compile(
                    design,
                    registry,
                    &d.scenario(t),
                    &ka_sim::SimOptions::default(),
                )
            {
                bad(f, e.to_string());
            }
        }
        for k in &d.requires {
            if !p.reference.nodes.iter().any(|n| n.kind == *k) {
                bad(
                    "reference.kbarch",
                    format!("the problem requires a {k:?} card"),
                );
            }
        }
        for (path, text) in &p.texts {
            if text.contains(TODO_MARKER) {
                issues.push(issue(
                    path.clone(),
                    format!("unfinished: contains {TODO_MARKER}"),
                ));
            }
        }
    }
    issues.sort();
    issues
}

impl ProblemDir {
    /// N1: the reference and naive designs measured on the first test, as a `points` docs row.
    pub fn points_doc(&self, registry: &Registry) -> Result<ka_store::DocRow, String> {
        let d = &self.def;
        let first = d.tests.first().ok_or("no tests")?;
        let point = |design: &Design| -> Result<ka_core::problem::DesignPoint, String> {
            let r = ka_judge::run_test(d, first, design, registry).map_err(|e| e.to_string())?;
            Ok(ka_core::problem::DesignPoint {
                cost_usd: r.cost_month,
                p95_ms: r.latency.p95_ms,
                p99_ms: r.latency.p99_ms,
                error_rate: r.error_rate,
            })
        };
        let points = ka_core::problem::ProblemPoints {
            reference: point(&self.reference)?,
            naive: point(&self.naive)?,
        };
        Ok(ka_store::DocRow {
            kind: "points".into(),
            id: d.id.clone(),
            json: serde_json::to_string(&points).map_err(|e| e.to_string())?,
        })
    }

    /// 1.1: the questions and answers as an `asks` docs row under `id`.
    pub fn asks_doc(&self, id: &str) -> Result<Option<ka_store::DocRow>, String> {
        let Some(f) = &self.asks else {
            return Ok(None);
        };
        Ok(Some(ka_store::DocRow {
            kind: "asks".into(),
            id: id.to_owned(),
            json: serde_json::to_string(f).map_err(|e| e.to_string())?,
        }))
    }

    /// 1.1: strict mode is offered: a proof exists. Only that travels, not the proof.
    pub fn strict_doc(&self, id: &str) -> Option<ka_store::DocRow> {
        self.strict.as_ref().map(|_| ka_store::DocRow {
            kind: "strict".into(),
            id: id.to_owned(),
            json: "{}".into(),
        })
    }

    /// 1.0: the obvious first design as a `first` docs row, for the picture beside the list.
    pub fn first_doc(&self, registry: &Registry) -> Result<ka_store::DocRow, String> {
        let bytes = ka_app::kbarch::to_bytes(&self.naive, registry).map_err(|e| e.message)?;
        Ok(ka_store::DocRow {
            kind: "first".into(),
            id: self.def.id.clone(),
            json: String::from_utf8(bytes).map_err(|e| e.to_string())?,
        })
    }

    /// N4: each twist's reference as a `twist` docs row (`<problem>~<twist>`): its design and
    /// its monthly cost on the twist's first test (the bar the cost score uses).
    pub fn twist_docs(&self, registry: &Registry) -> Result<Vec<ka_store::DocRow>, String> {
        let mut out = Vec::new();
        for (tid, design) in &self.twist_refs {
            let tw = self
                .def
                .twists
                .iter()
                .find(|t| &t.id == tid)
                .ok_or("a twist reference without its twist")?;
            let def = ka_core::twist::apply_twist(&self.def, tw);
            let first = def.tests.first().ok_or("no tests")?;
            let run =
                ka_judge::run_test(&def, first, design, registry).map_err(|e| e.to_string())?;
            let doc = ka_core::twist::TwistReference {
                design: String::from_utf8(
                    ka_app::kbarch::to_bytes(design, registry).map_err(|e| e.message)?,
                )
                .map_err(|e| e.to_string())?,
                ref_cost: run.cost_month,
            };
            out.push(ka_store::DocRow {
                kind: "twist".into(),
                id: def.id.clone(),
                json: serde_json::to_string(&doc).map_err(|e| e.to_string())?,
            });
        }
        Ok(out)
    }

    /// The `content.db` row. `ref_cost` and `ref_p95_ms` are the reference's monthly cost and
    /// p95 on the first test.
    pub fn row(&self, registry: &Registry) -> Result<ka_store::ProblemRow, String> {
        let d = &self.def;
        let first = d.tests.first().ok_or("no tests")?;
        let run =
            ka_judge::run_test(d, first, &self.reference, registry).map_err(|e| e.to_string())?;
        Ok(ka_store::ProblemRow {
            id: d.id.clone(),
            number: i64::from(d.number),
            set: i64::from(d.set),
            difficulty: serde_json::to_value(d.difficulty)
                .ok()
                .and_then(|v| v.as_str().map(str::to_owned))
                .unwrap_or_default(),
            title_en: d.title.clone(),
            title_es: d.title_es.clone(),
            title_pt: d.title_pt.clone(),
            teaches_en: d.teaches.clone(),
            teaches_es: d.teaches_es.clone(),
            teaches_pt: d.teaches_pt.clone(),
            tags: d.tags.clone(),
            nfr: serde_json::to_string(&d.nfr).map_err(|e| e.to_string())?,
            def: serde_json::to_string(d).map_err(|e| e.to_string())?,
            statement_en: self.statement_en.clone(),
            statement_es: self.statement_es.clone(),
            hints_en: self.hints_en.clone(),
            hints_es: self.hints_es.clone(),
            editorial_en: self.editorial_en.clone(),
            editorial_es: self.editorial_es.clone(),
            statement_pt: self.statement_pt.clone(),
            hints_pt: self.hints_pt.clone(),
            editorial_pt: self.editorial_pt.clone(),
            reference: String::from_utf8(
                ka_app::kbarch::to_bytes(&self.reference, registry).map_err(|e| e.message)?,
            )
            .map_err(|e| e.to_string())?,
            ref_cost: run.cost_month,
            ref_p95_ms: run.latency.p95_ms,
            track: d.track.id().into(),
            challenge_ratio: self.challenge_ratio(),
        })
    }
}

/// Review F3: an error limit a learner can read. Above 10% (or availability under 90%) the
/// limit is usually covering retried attempts, which aren't errors; judge `lost` instead.
pub fn loose_limits(def: &ka_core::problem::ProblemDef) -> Vec<String> {
    let mut out = Vec::new();
    for t in &def.tests {
        let p = def.pass_for(t);
        if p.error_rate.is_some_and(|e| e > 0.1) {
            out.push(format!("test {}: an error limit above 10%", t.id));
        }
        if p.availability.is_some_and(|a| a < 0.9) {
            out.push(format!("test {}: an availability limit under 90%", t.id));
        }
    }
    out
}
