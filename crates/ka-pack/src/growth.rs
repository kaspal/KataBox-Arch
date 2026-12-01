//! N8 story mode: `content/story/story.toml` and one reference design per chapter
//! (`content/story/<chapter>.kbarch`) (ADR 0024).
//!
//! - Structural: the base problem exists, chapters are numbered 1..n with unique ids and
//!   EN/ES text, lessons and game days exist, every chapter has its reference.
//! - `--run` (`check_story`): every chapter's reference is Accepted on every test of the
//!   chapter on 20 seeds, and (from chapter 2) the previous chapter's reference fails the
//!   chapter: the change must call for a change to the design.

use std::collections::BTreeSet;
use std::path::Path;

use ka_core::growth::{StoryDef, chapter_problem};
use ka_core::problem::ProblemDef;
use ka_core::twist::TwistReference;
use ka_core::{Design, Registry};
use ka_judge::Verdict;

use crate::{Issue, TODO_MARKER, issue};

pub const STORY_SEEDS: u32 = 20;

#[derive(Debug, Clone)]
pub struct StoryDir {
    pub def: StoryDef,
    pub base: ProblemDef,
    /// One per chapter, in chapter order.
    pub references: Vec<Design>,
}

pub fn load_story(root: &Path, registry: &Registry) -> Result<Option<StoryDir>, Vec<Issue>> {
    let path = root.join("story").join("story.toml");
    if !path.exists() {
        return Ok(None);
    }
    let text = std::fs::read_to_string(&path)
        .map_err(|e| vec![issue("story/story.toml", e.to_string())])?;
    let def: StoryDef =
        toml::from_str(&text).map_err(|e| vec![issue("story/story.toml", e.to_string())])?;
    let base_text =
        std::fs::read_to_string(root.join("problems").join(&def.base).join("problem.toml"))
            .map_err(|e| {
                vec![issue(
                    "story/story.toml",
                    format!("base problem `{}`: {e}", def.base),
                )]
            })?;
    let base: ProblemDef = toml::from_str(&base_text)
        .map_err(|e| vec![issue("story/story.toml", format!("base problem: {e}"))])?;
    let mut references = Vec::new();
    let mut issues = Vec::new();
    for ch in &def.chapters {
        let f = format!("story/{}.kbarch", ch.change.id);
        match std::fs::read_to_string(root.join(&f)) {
            Ok(t) => match ka_app::kbarch::parse(t.as_bytes(), registry) {
                Ok(d) => references.push(d),
                Err(e) => issues.push(issue(&f, e.message)),
            },
            Err(e) => issues.push(issue(
                &f,
                format!("the chapter's reference is missing: {e}"),
            )),
        }
    }
    if issues.is_empty() {
        Ok(Some(StoryDir {
            def,
            base,
            references,
        }))
    } else {
        Err(issues)
    }
}

pub fn validate_story(
    s: &StoryDir,
    sample_ids: &BTreeSet<String>,
    drill_ids: &BTreeSet<String>,
) -> Vec<Issue> {
    let mut issues = Vec::new();
    let file = "story/story.toml";
    let mut bad = |m: String| issues.push(issue(file, m));
    let d = &s.def;
    for (what, t) in [
        ("title", &d.title),
        ("title_es", &d.title_es),
        ("intro", &d.intro),
        ("intro_es", &d.intro_es),
    ] {
        if t.trim().is_empty() || t.contains(TODO_MARKER) {
            bad(format!("`{what}` is empty or a TODO"));
        }
    }
    if d.chapters.is_empty() {
        bad("a story needs chapters".into());
    }
    let mut ids = BTreeSet::new();
    for (i, ch) in d.chapters.iter().enumerate() {
        let c = &ch.change;
        if ch.number as usize != i + 1 {
            bad(format!("chapter `{}` must be number {}", c.id, i + 1));
        }
        if !ids.insert(c.id.as_str()) {
            bad(format!("chapter id `{}` twice", c.id));
        }
        for (what, t) in [
            ("title", &c.title),
            ("title_es", &c.title_es),
            ("brief", &c.brief),
            ("brief_es", &c.brief_es),
            ("headline", &ch.headline),
            ("headline_es", &ch.headline_es),
        ] {
            if t.trim().is_empty() || t.contains(TODO_MARKER) {
                bad(format!("chapter `{}`: `{what}` is empty or a TODO", c.id));
            }
        }
        if !(c.traffic_x > 0.0 && c.traffic_x <= 20.0 && c.budget_x > 0.0 && c.budget_x <= 20.0) {
            bad(format!(
                "chapter `{}`: traffic_x and budget_x must be in (0, 20]",
                c.id
            ));
        }
        if let Some(l) = &ch.lesson
            && !sample_ids.contains(l)
        {
            bad(format!("chapter `{}`: no lesson `{l}`", c.id));
        }
        if let Some(g) = &ch.game_day
            && !drill_ids.contains(g)
        {
            bad(format!("chapter `{}`: no game day `{g}`", c.id));
        }
    }
    issues
}

/// The stored story rows: the story itself, and each chapter's reference with its cost.
pub fn story_docs(s: &StoryDir, registry: &Registry) -> Result<Vec<ka_store::DocRow>, String> {
    let mut rows = vec![ka_store::DocRow {
        kind: "story".into(),
        id: s.def.id.clone(),
        json: serde_json::to_string(&s.def).map_err(|e| e.to_string())?,
    }];
    for (ch, design) in s.def.chapters.iter().zip(&s.references) {
        let p = chapter_problem(&s.base, ch);
        let first = p.tests.first().ok_or("no tests")?;
        let run = ka_judge::run_test(&p, first, design, registry).map_err(|e| e.to_string())?;
        let doc = TwistReference {
            design: String::from_utf8(
                ka_app::kbarch::to_bytes(design, registry).map_err(|e| e.message)?,
            )
            .map_err(|e| e.to_string())?,
            ref_cost: run.cost_month,
        };
        rows.push(ka_store::DocRow {
            kind: "story-ref".into(),
            id: p.id.clone(),
            json: serde_json::to_string(&doc).map_err(|e| e.to_string())?,
        });
    }
    Ok(rows)
}

/// `--run`: every reference passes its chapter on every seed, and each chapter's change
/// breaks the previous chapter's design.
pub fn check_story(s: &StoryDir, registry: &Registry, verbose: bool) -> (Vec<Issue>, Vec<String>) {
    let mut issues = Vec::new();
    let mut details = Vec::new();
    for (i, (ch, design)) in s.def.chapters.iter().zip(&s.references).enumerate() {
        let file = format!("story/{}.kbarch", ch.change.id);
        let p = chapter_problem(&s.base, ch);
        let first = ka_judge::judge(&p, design, registry, 1.0);
        let ref_cost = first.cost_month;
        let mut passed = 0;
        for k in 0..STORY_SEEDS {
            let mut def = p.clone();
            if k > 0 {
                def.id = format!("{}~{k}", p.id);
            }
            if ka_judge::judge(&def, design, registry, ref_cost).verdict == Verdict::Accepted {
                passed += 1;
            }
        }
        let prev = (i > 0).then(|| ka_judge::judge(&p, &s.references[i - 1], registry, ref_cost));
        details.push(format!(
            "  {} {}: reference ${:.0} of ${:.0}, {passed}/{STORY_SEEDS} seeds; previous chapter's design: {}",
            ch.number,
            ch.change.id,
            ref_cost,
            p.nfr.budget_usd,
            prev.as_ref().map_or("-".to_owned(), |j| crate::run::summary(j))
        ));
        if passed < STORY_SEEDS {
            issues.push(issue(
                &file,
                format!("must be Accepted on every test on every seed: {passed}/{STORY_SEEDS}"),
            ));
        }
        if let Some(j) = prev
            && j.verdict == Verdict::Accepted
        {
            issues.push(issue(&file, "the previous chapter's design passes this chapter: the change must call for a new design"));
        }
    }
    if verbose {
        for d in &details {
            println!("{d}");
        }
    }
    (issues, details)
}
