//! The eval set offline (A9.5): the cases are consistent with content, and the recorded answers
//! in `eval/recorded/` go through the real parser, validator and scorer. No provider is called.
//!
//! The recorded answers are hand-written stand-ins in the model's output format (the overnight
//! run never calls a real provider); `ka-review eval --record` replaces them with real ones.

use ka_review::contract::{AiOutput, Ctx, parse};
use ka_review::eval::{CaseFile, CaseKind, CaseResult, RunInfo, report, score, summarise};
use ka_review::provider::Feature;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn cases() -> CaseFile {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("eval/cases.json");
    serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
}

fn design_nodes(rel: &str) -> HashSet<String> {
    let bytes = std::fs::read(root().join(rel)).unwrap();
    let d = ka_core::kbarch::parse(&bytes, &ka_core::registry::registry())
        .unwrap_or_else(|e| panic!("{rel}: {e:?}"));
    d.nodes.into_iter().map(|n| n.id).collect()
}

#[test]
fn cases_match_the_content() {
    let file = cases();
    let flaws: Vec<_> = file
        .cases
        .iter()
        .filter(|c| c.kind == CaseKind::Flaw)
        .collect();
    let refs: Vec<_> = file
        .cases
        .iter()
        .filter(|c| c.kind == CaseKind::Reference)
        .collect();
    // Every Flaw Finder design is a case, and five Set 1–2 references.
    let mut dirs: Vec<String> = std::fs::read_dir(root().join("content/flaws"))
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    dirs.sort();
    let mut ids: Vec<String> = flaws
        .iter()
        .map(|c| c.id.trim_start_matches("flaw-").to_string())
        .collect();
    ids.sort();
    assert_eq!(ids, dirs);
    assert_eq!(refs.len(), 5);
    let mut seen = HashSet::new();
    for c in &file.cases {
        assert!(seen.insert(&c.id), "duplicate case {}", c.id);
        let nodes = design_nodes(&c.design);
        match c.kind {
            CaseKind::Flaw => {
                assert!(!c.must_raise.is_empty(), "{}", c.id);
                assert!(c.no_high.is_empty(), "{}", c.id);
                assert!(c.brief.text.is_some(), "{}", c.id);
            }
            CaseKind::Reference => {
                assert!(c.must_raise.is_empty(), "{}", c.id);
                assert!(!c.no_high.is_empty(), "{}", c.id);
                let p = c.problem_id.as_deref().unwrap();
                assert_eq!(c.design, format!("content/problems/{p}/reference.kbarch"));
                let toml = std::fs::read_to_string(
                    root().join(format!("content/problems/{p}/problem.toml")),
                )
                .unwrap();
                assert!(
                    toml.lines().any(|l| l == "set = 1" || l == "set = 2"),
                    "{p} is not in Set 1 or 2"
                );
                let brief = c.brief.file.as_deref().unwrap();
                assert!(root().join(brief).is_file(), "{brief}");
            }
        }
        for e in c.must_raise.iter().chain(&c.no_high) {
            assert!(!e.nodes.is_empty() && !e.categories.is_empty(), "{}", c.id);
            for n in &e.nodes {
                assert!(nodes.contains(n), "{}: no node {n} in {}", c.id, c.design);
            }
        }
    }
}

#[test]
fn recorded_answers_parse_validate_and_score() {
    let file = cases();
    let mut results: Vec<CaseResult> = Vec::new();
    for c in &file.cases {
        let text = std::fs::read_to_string(
            Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("eval/recorded/{}.json", c.id)),
        )
        .unwrap_or_else(|_| panic!("no recorded answer for {}", c.id));
        // The same context the live run validates against: the design's nodes, no Guide links.
        let ctx = Ctx {
            nodes: design_nodes(&c.design),
            ..Ctx::default()
        };
        match parse(Feature::Review, &text, &ctx) {
            Ok(AiOutput::Review(r)) => results.push(score(c, &r)),
            Ok(_) => panic!("{}: not a review", c.id),
            Err(errs) => panic!("{}: {errs:?}", c.id),
        }
    }
    let s = summarise(&results);
    assert_eq!((s.flaws, s.found), (13, 11));
    assert_eq!(
        (s.references, s.references_alarmed, s.false_alarms),
        (5, 1, 1)
    );
    assert_eq!(s.errors, 0);
    let missed: Vec<&str> = results
        .iter()
        .filter(|r| r.kind == CaseKind::Flaw && !r.found())
        .map(|r| r.id.as_str())
        .collect();
    // replica-reads: right node, wrong category (and the reliability note is only low).
    // small-pool: blames the database, not the app's thread pool.
    assert_eq!(missed, ["flaw-replica-reads", "flaw-small-pool"]);
    let alarmed: Vec<&str> = results
        .iter()
        .filter(|r| !r.false_alarms.is_empty())
        .map(|r| r.id.as_str())
        .collect();
    assert_eq!(alarmed, ["ref-news-feed"]);
    let md = report(
        &RunInfo {
            date: "2026-12-06".into(),
            provider: "recorded".into(),
            model: "stand-in".into(),
            input_tokens: 0,
            output_tokens: 0,
            source: "recorded".into(),
        },
        &results,
    );
    assert!(md.contains("**11 of 13 flaws found** (85%)"), "{md}");
    assert!(md.contains("False alarms: **1** high-severity, on 1 of 5 reference designs"));
    assert!(md.contains(
        "| ref-news-feed | reference | false alarm: A single database holds every post |"
    ));
}
