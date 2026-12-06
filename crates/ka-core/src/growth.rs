//! N8: story mode, "From 100 users to 100 million". One base problem grows over eight
//! chapters. Each chapter is the base with a change (traffic, budget, a Region lost, a new
//! rule, its own tests), written as a twist (ADR 0020). A chapter opens when the previous
//! one is solved and starts from the player's own design of it. A lesson comes before a
//! chapter and a game day after it (ADR 0024).

use serde::{Deserialize, Serialize};

use crate::problem::ProblemDef;
use crate::twist::{TwistDef, apply_twist};

/// The prefix of a chapter's problem id: `story--<chapter>`.
pub const STORY_PREFIX: &str = "story--";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ChapterDef {
    pub number: u32,
    /// One line: what the users (or the company) want now.
    pub headline: String,
    pub headline_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub headline_pt: String,
    /// The change from the base problem: its `id` is the chapter's id, its `title` and
    /// `brief` the chapter's.
    pub change: TwistDef,
    /// A lesson (sample id) to watch before the chapter.
    #[serde(default)]
    pub lesson: Option<String>,
    /// A game day (drill id) to play after it.
    #[serde(default)]
    pub game_day: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct StoryDef {
    pub id: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub title_pt: String,
    /// The opening (Markdown).
    pub intro: String,
    pub intro_es: String,
    /// ADR 0026: the Brazilian Portuguese twin (English when empty).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub intro_pt: String,
    /// The problem every chapter changes.
    pub base: String,
    #[serde(rename = "chapter")]
    pub chapters: Vec<ChapterDef>,
}

/// The problem id of a chapter.
pub fn chapter_problem_id(chapter: &str) -> String {
    format!("{STORY_PREFIX}{chapter}")
}

/// The chapter id in a story problem id.
pub fn chapter_of(problem_id: &str) -> Option<&str> {
    problem_id.strip_prefix(STORY_PREFIX)
}

/// A chapter as a problem: the base with the chapter's change.
pub fn chapter_problem(base: &ProblemDef, ch: &ChapterDef) -> ProblemDef {
    let mut d = apply_twist(base, &ch.change);
    d.id = chapter_problem_id(&ch.change.id);
    d.title = ch.change.title.clone();
    d.title_es = ch.change.title_es.clone();
    d.title_pt = ch.change.title_pt.clone();
    // A chapter is a stop on the story, not a problem with its own "what if"s.
    d.twists.clear();
    d
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_chapter_is_the_base_with_its_change() {
        let base: ProblemDef = toml::from_str(
            r#"
id = "url-shortener"
number = 1
set = 1
difficulty = "easy"
title = "URL Shortener"
title_es = "Acortador"
teaches = "x"
teaches_es = "x"
[nfr]
peak_rps = 12000
p95_ms = 80
availability = 0.999
budget_usd = 2100
[[request_types]]
id = "redirect"
share = 1.0
route = ["compute", "datastore"]
[[tests]]
id = "normal"
name = "Normal"
name_es = "Normal"
[pass]
error_rate = 0.01
"#,
        )
        .unwrap();
        let story: StoryDef = toml::from_str(
            r#"
id = "growth"
title = "From 100 users to 100 million"
title_es = "De 100 usuarios a 100 millones"
intro = "i"
intro_es = "i"
base = "url-shortener"

[[chapter]]
number = 1
headline = "h"
headline_es = "h"
lesson = "hello-traffic"
game_day = "bad-deploy"

[chapter.change]
id = "launch"
title = "Launch day"
title_es = "Día del lanzamiento"
brief = "b"
brief_es = "b"
traffic_x = 0.005
budget_x = 0.1
"#,
        )
        .unwrap();
        let ch = &story.chapters[0];
        let p = chapter_problem(&base, ch);
        assert_eq!(p.id, "story--launch");
        assert_eq!(p.title, "Launch day");
        assert_eq!(p.nfr.peak_rps, 60.0);
        assert_eq!(p.nfr.budget_usd, 210.0);
        assert_eq!(chapter_of(&p.id), Some("launch"));
        assert_eq!(chapter_of("url-shortener"), None);
    }
}
