//! `ka-pack`: reads `content/`, validates it and builds `content.db` (ADR 0008).
//!
//! - `load_problems` reads every `content/problems/<id>/` folder.
//! - `validate_problems` is the structural check: files, EN/ES parity, ids, routes, designs.
//!   It is fast and needs no simulation, so the desktop build script can run it (review A5).
//! - `run::run_checks` is `validate --run`: with `ka-judge`, the reference passes every
//!   test and the naive design fails at least one hidden test.
//! - `load_samples` / `validate_samples` do the same for `content/samples/<id>/`, and
//!   `samples::check_callouts` is their part of `validate --run`.
//! - `build_content` turns validated content into rows, and `write_db` writes the file.

pub mod author;
pub mod challenge;
pub mod coverage;
pub mod decide;
pub mod flaws;
pub mod gamedays;
pub mod growth;
pub mod guide;
pub mod kbpack;
pub mod lessons;
pub mod losses;
pub mod migrate;
pub mod outages;
pub mod patterns;
pub mod practice;
pub mod problems;
pub mod recorder;
pub mod review;
pub mod run;
pub mod samples;
pub mod scaffold;
pub mod strict;

use std::path::Path;

use sha2::{Digest, Sha256};

pub use guide::{GuideDir, load_guide, validate_guide};
pub use problems::{ProblemDir, load_problems, validate_problems};
pub use samples::{SampleDir, load_concepts, load_samples, validate_concepts, validate_samples};

/// A problem with the content: the file (relative to the content root) and what is wrong.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct Issue {
    pub path: String,
    pub message: String,
}

impl std::fmt::Display for Issue {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.path, self.message)
    }
}

pub(crate) fn issue(path: impl Into<String>, message: impl Into<String>) -> Issue {
    Issue {
        path: path.into(),
        message: message.into(),
    }
}

/// The marker `ka-pack new` leaves in templates; content with it is unfinished.
pub const TODO_MARKER: &str = "TODO(ka-pack)";

/// A hash of every file under `root`, in path order: the content version in `meta`.
pub fn content_hash(root: &Path) -> std::io::Result<String> {
    let mut files = Vec::new();
    collect(root, root, &mut files)?;
    files.sort();
    let mut h = Sha256::new();
    for rel in files {
        h.update(rel.as_bytes());
        h.update([0]);
        h.update(std::fs::read(root.join(&rel))?);
        h.update([0]);
    }
    Ok(h.finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>())
}

fn collect(root: &Path, dir: &Path, out: &mut Vec<String>) -> std::io::Result<()> {
    if !dir.exists() {
        return Ok(());
    }
    for e in std::fs::read_dir(dir)? {
        let e = e?;
        let p = e.path();
        if p.is_dir() {
            collect(root, &p, out)?;
        } else {
            let rel = p
                .strip_prefix(root)
                .unwrap_or(&p)
                .to_string_lossy()
                .replace('\\', "/");
            out.push(rel);
        }
    }
    Ok(())
}

/// `f` for each item, on as many threads as the machine has; the answers keep the items' order.
pub(crate) fn on_threads<T: Sync, R: Send>(items: &[T], f: impl Fn(&T) -> R + Sync) -> Vec<R> {
    let next = std::sync::atomic::AtomicUsize::new(0);
    let workers = std::thread::available_parallelism()
        .map_or(4, |n| n.get())
        .min(items.len());
    let mut done: Vec<(usize, R)> = std::thread::scope(|s| {
        let hands: Vec<_> = (0..workers)
            .map(|_| {
                s.spawn(|| {
                    let mut mine = Vec::new();
                    loop {
                        let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        let Some(item) = items.get(i) else {
                            return mine;
                        };
                        mine.push((i, f(item)));
                    }
                })
            })
            .collect();
        hands
            .into_iter()
            .flat_map(|h| h.join().expect("a worker of the content build"))
            .collect()
    });
    done.sort_by_key(|(i, _)| *i);
    done.into_iter().map(|(_, r)| r).collect()
}

/// Build the rows of `content.db` from validated content.
pub fn build_content(
    root: &Path,
    registry: &ka_core::Registry,
) -> Result<ka_store::ContentData, Vec<Issue>> {
    let problems = load_problems(root, registry)?;
    let samples = load_samples(root, registry)?;
    let guide = load_guide(root)?;
    let concepts = load_concepts(root, registry)?;
    let patterns = patterns::load_patterns(root, registry)?;
    let flows = decide::load_decide(root)?;
    let glossary = decide::load_glossary(root)?;
    let practice = practice::load_practice(root, registry)?;
    let lessons = lessons::load_lessons(root)?;
    let mut issues = validate_problems(&problems, registry);
    issues.extend(problems::all_asked(&problems));
    issues.extend(practice::validate_practice(&practice, &problems, registry));
    issues.extend(validate_samples(&samples, &problems, registry));
    issues.extend(validate_guide(&guide, &problems, registry));
    issues.extend(validate_concepts(&concepts, &problems, registry));
    issues.extend(patterns::validate_patterns(&patterns, &problems, registry));
    issues.extend(decide::validate_decide(&flows));
    issues.extend(decide::validate_glossary(&glossary, &decide::corpus(root)));
    issues.extend(lessons::validate_lessons(
        &lessons,
        &lessons::Known {
            guides: flows.iter().map(|f| f.flow.id.clone()).collect(),
            katabox: practice.katabox.clone(),
        },
    ));
    if !issues.is_empty() {
        return Err(issues);
    }
    let hash =
        content_hash(root).map_err(|e| vec![issue(root.display().to_string(), e.to_string())])?;
    let mut rows = Vec::new();
    let mut points = Vec::new();
    // Each problem and sample is simulated here, which is most of the work of a build.
    for made in on_threads(&problems, |p| {
        let mut docs = vec![p.points_doc(registry)?, p.first_doc(registry)?];
        docs.extend(p.twist_docs(registry)?);
        docs.extend(p.asks_doc(&p.def.id)?);
        docs.extend(p.strict_doc(&p.def.id));
        Ok((p.row(registry)?, docs))
    })
    .into_iter()
    .zip(&problems)
    .map(|(r, p)| r.map_err(|m: String| vec![issue(p.dir.clone(), m)]))
    {
        let (row, docs) = made?;
        rows.push(row);
        points.extend(docs);
    }
    let sample_rows = on_threads(&samples, |s| samples::sample_row(s, registry))
        .into_iter()
        .zip(&samples)
        .map(|(r, s)| r.map_err(|m| vec![issue(s.dir.clone(), m)]))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(ka_store::ContentData {
        meta: vec![
            ("content_hash".into(), hash),
            ("schema".into(), ka_store::CONTENT_SCHEMA.to_string()),
            ("app_version".into(), env!("CARGO_PKG_VERSION").into()),
        ],
        problems: rows,
        samples: sample_rows,
        decide: flows
            .iter()
            .map(|f| {
                Ok(ka_store::JsonRow {
                    id: f.flow.id.clone(),
                    json: serde_json::to_string(&f.flow)
                        .map_err(|e| vec![issue(&f.path, e.to_string())])?,
                })
            })
            .collect::<Result<_, Vec<Issue>>>()?,
        glossary: glossary
            .iter()
            .map(|t| {
                Ok(ka_store::JsonRow {
                    id: t.id.clone(),
                    json: serde_json::to_string(t)
                        .map_err(|e| vec![issue("glossary.toml", e.to_string())])?,
                })
            })
            .collect::<Result<_, Vec<Issue>>>()?,
        patterns: patterns
            .iter()
            .map(|p| patterns::pattern_row(p, registry))
            .collect::<Result<_, _>>()
            .map_err(|m| vec![issue("patterns", m)])?,
        concepts: concepts
            .iter()
            .map(|c| samples::concept_row(c, registry))
            .collect::<Result<_, _>>()
            .map_err(|m| vec![issue("concepts", m)])?,
        guide: guide
            .iter()
            .map(guide::guide_row)
            .collect::<Result<_, _>>()
            .map_err(|m| vec![issue("guide", m)])?,
        docs: practice::practice_docs(&practice, registry)
            .map_err(|m| vec![issue("practice", m)])?
            .into_iter()
            .chain(points)
            .chain(
                lessons::lesson_docs(&lessons, &practice.katabox, registry)
                    .map_err(|m| vec![issue("lessons", m)])?,
            )
            .collect(),
    })
}

/// Write `content.db` (a current-thread runtime of its own, so build scripts can call it).
pub fn write_db(out: &Path, data: &ka_store::ContentData) -> Result<(), String> {
    tokio::runtime::Builder::new_current_thread()
        .enable_time()
        .build()
        .map_err(|e| e.to_string())?
        .block_on(ka_store::write_content(out, data))
        .map_err(|e| e.to_string())
}
