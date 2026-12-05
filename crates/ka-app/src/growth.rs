//! N8: story mode. The story (`content.db` docs `story`) is one base problem changed chapter
//! by chapter; a chapter is a problem `story--<chapter>` built here from the base and the
//! chapter's change, with its reference (docs `story-ref`). A chapter opens when the one
//! before is solved, and starts from the player's best design of it (ADR 0024).

use ka_core::growth::{ChapterDef, StoryDef, chapter_problem, chapter_problem_id};
use ka_core::problem::ProblemDef;
use ka_core::twist::TwistReference;
use serde::Serialize;

use crate::problems::pt;
use crate::{App, AppError, AppErrorCode, Result};

/// A lesson or game day a chapter points to, as the chapter map shows it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct StoryLink {
    pub id: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    /// Watched (a lesson) or played (a game day).
    pub done: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ChapterView {
    pub id: String,
    pub number: u32,
    /// The problem to open: `story--<chapter>`.
    pub problem_id: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    pub headline: String,
    pub headline_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub headline_pt: Option<String>,
    pub brief: String,
    pub brief_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub brief_pt: Option<String>,
    /// "locked", "open", "attempted" or "solved".
    pub status: String,
    pub best_score: Option<i64>,
    pub lesson: Option<StoryLink>,
    pub game_day: Option<StoryLink>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct StoryView {
    pub id: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    pub intro: String,
    pub intro_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub intro_pt: Option<String>,
    pub chapters: Vec<ChapterView>,
    pub solved: u32,
}

fn bad_content(e: impl std::fmt::Display) -> AppError {
    AppError::new(AppErrorCode::Internal, format!("content.db: {e}"))
}

impl App {
    async fn story_def(&self) -> Result<Option<StoryDef>> {
        match self
            .content()?
            .docs("story")
            .await
            .map_err(AppError::from)?
            .into_iter()
            .next()
        {
            Some(row) => Ok(Some(serde_json::from_str(&row.json).map_err(bad_content)?)),
            None => Ok(None),
        }
    }

    /// The story with each chapter's state; `None` when the content has no story.
    pub async fn story(&self) -> Result<Option<StoryView>> {
        let Some(story) = self.story_def().await? else {
            return Ok(None);
        };
        let statuses = self.user.problem_statuses().await.map_err(AppError::from)?;
        let samples = self.list_samples().await.unwrap_or_default();
        let watched = self.watched_samples().await.unwrap_or_default();
        let drills = self.game_days().await.unwrap_or_default();
        let mut chapters = Vec::new();
        let mut previous_solved = true;
        for ch in &story.chapters {
            let pid = chapter_problem_id(&ch.change.id);
            let st = statuses.iter().find(|s| s.problem_id == pid);
            let status = match st.map(|s| s.status.as_str()) {
                Some("solved") => "solved",
                Some(_) if previous_solved => "attempted",
                _ if previous_solved => "open",
                _ => "locked",
            };
            previous_solved = status == "solved";
            chapters.push(ChapterView {
                id: ch.change.id.clone(),
                number: ch.number,
                problem_id: pid,
                title: ch.change.title.clone(),
                title_es: ch.change.title_es.clone(),
                title_pt: pt(&ch.change.title_pt),
                headline: ch.headline.clone(),
                headline_es: ch.headline_es.clone(),
                headline_pt: pt(&ch.headline_pt),
                brief: ch.change.brief.clone(),
                brief_es: ch.change.brief_es.clone(),
                brief_pt: pt(&ch.change.brief_pt),
                status: status.to_owned(),
                best_score: st.map(|s| s.best_score),
                lesson: ch.lesson.as_ref().and_then(|l| {
                    samples.iter().find(|s| &s.id == l).map(|s| StoryLink {
                        id: s.id.clone(),
                        title: s.title.clone(),
                        title_es: s.title_es.clone(),
                        title_pt: None,
                        done: watched.contains(&s.id),
                    })
                }),
                game_day: ch.game_day.as_ref().and_then(|g| {
                    drills.iter().find(|d| &d.id == g).map(|d| StoryLink {
                        id: d.id.clone(),
                        title: d.title.clone(),
                        title_es: d.title_es.clone(),
                        title_pt: d.title_pt.clone(),
                        done: d.plays > 0,
                    })
                }),
            });
        }
        let solved =
            u32::try_from(chapters.iter().filter(|c| c.status == "solved").count()).unwrap_or(0);
        Ok(Some(StoryView {
            id: story.id,
            title: story.title,
            title_es: story.title_es,
            title_pt: pt(&story.title_pt),
            intro: story.intro,
            intro_es: story.intro_es,
            intro_pt: pt(&story.intro_pt),
            chapters,
            solved,
        }))
    }

    /// The chapter before `chapter` (None for the first).
    async fn chapter_and_previous(
        &self,
        chapter: &str,
    ) -> Result<(StoryDef, ChapterDef, Option<ChapterDef>)> {
        let story = self
            .story_def()
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no story"))?;
        let i = story
            .chapters
            .iter()
            .position(|c| c.change.id == chapter)
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("chapter {chapter}")))?;
        let ch = story.chapters[i].clone();
        let prev = i.checked_sub(1).map(|j| story.chapters[j].clone());
        Ok((story, ch, prev))
    }

    /// The row of `story--<chapter>`: the base problem as the chapter changes it, the
    /// chapter's story before the base statement, and the chapter's reference.
    pub(crate) async fn chapter_row(&self, chapter: &str) -> Result<ka_store::ProblemRow> {
        let (story, ch, prev) = self.chapter_and_previous(chapter).await?;
        if let Some(p) = &prev {
            let pid = chapter_problem_id(&p.change.id);
            let solved = self
                .user
                .problem_statuses()
                .await
                .map_err(AppError::from)?
                .iter()
                .any(|s| s.problem_id == pid && s.status == "solved");
            if !solved {
                return Err(AppError::new(
                    AppErrorCode::ChapterLocked,
                    format!("{pid} isn't solved yet"),
                ));
            }
        }
        let row = Box::pin(self.problem_row(&story.base)).await?;
        let base: ProblemDef = serde_json::from_str(&row.def).map_err(bad_content)?;
        let def = chapter_problem(&base, &ch);
        let reference: TwistReference = serde_json::from_str(
            &self
                .content()?
                .doc("story-ref", &def.id)
                .await
                .map_err(AppError::from)?
                .ok_or_else(|| bad_content(format!("no reference for {}", def.id)))?
                .json,
        )
        .map_err(bad_content)?;
        let mut r = row.clone();
        r.id = def.id.clone();
        r.title_en = def.title.clone();
        r.title_es = def.title_es.clone();
        r.title_pt = def.title_pt.clone();
        r.nfr = serde_json::to_string(&def.nfr).map_err(bad_content)?;
        r.def = serde_json::to_string(&def).map_err(bad_content)?;
        r.statement_en = format!(
            "## Chapter {}: {}\n\n*{}*\n\n{}\n\n---\n\n{}",
            ch.number, ch.change.title, ch.headline, ch.change.brief, row.statement_en
        );
        r.statement_es = format!(
            "## Capítulo {}: {}\n\n*{}*\n\n{}\n\n---\n\n{}",
            ch.number, ch.change.title_es, ch.headline_es, ch.change.brief_es, row.statement_es
        );
        r.statement_pt = if ch.change.title_pt.is_empty() || row.statement_pt.is_empty() {
            String::new()
        } else {
            format!(
                "## Capítulo {}: {}\n\n*{}*\n\n{}\n\n---\n\n{}",
                ch.number, ch.change.title_pt, ch.headline_pt, ch.change.brief_pt, row.statement_pt
            )
        };
        r.challenge_ratio = None;
        r.reference = reference.design;
        r.ref_cost = reference.ref_cost;
        Ok(r)
    }

    /// Where a chapter starts: the player's best design of the chapter before.
    pub(crate) async fn chapter_start(&self, chapter: &str) -> Result<Option<ka_core::Design>> {
        let (_, _, prev) = self.chapter_and_previous(chapter).await?;
        match prev {
            Some(p) => self.best_design(&chapter_problem_id(&p.change.id)).await,
            None => Ok(None),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;

    async fn app() -> App {
        let dir = temp_dir("growth");
        let story: StoryDef = toml::from_str(
            r#"
id = "growth"
title = "Growth"
title_es = "Crecimiento"
intro = "i"
intro_es = "i"
base = "demo"

[[chapter]]
number = 1
headline = "A few friends."
headline_es = "Unos amigos."
[chapter.change]
id = "small"
title = "Small"
title_es = "Pequeño"
brief = "Tiny."
brief_es = "Diminuto."
traffic_x = 0.1

[[chapter]]
number = 2
headline = "Everyone."
headline_es = "Todos."
[chapter.change]
id = "big"
title = "Big"
title_es = "Grande"
brief = "Twice."
brief_es = "El doble."
traffic_x = 2
budget_x = 2
"#,
        )
        .unwrap();
        let reg = ka_core::registry();
        let design = String::from_utf8(
            crate::kbarch::to_bytes(&crate::problems::tests::design(), &reg).unwrap(),
        )
        .unwrap();
        let reference = |id: &str| ka_store::DocRow {
            kind: "story-ref".into(),
            id: id.into(),
            json: serde_json::to_string(&TwistReference {
                design: design.clone(),
                ref_cost: 400.0,
            })
            .unwrap(),
        };
        let content = dir.join("content.db");
        ka_store::write_content(
            &content,
            &ka_store::ContentData {
                problems: vec![crate::problems::tests::demo_row(None)],
                docs: vec![
                    ka_store::DocRow {
                        kind: "story".into(),
                        id: "growth".into(),
                        json: serde_json::to_string(&story).unwrap(),
                    },
                    reference("story--small"),
                    reference("story--big"),
                ],
                ..Default::default()
            },
        )
        .await
        .unwrap();
        App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: Some(content),
            packs_dir: None,
        })
        .await
        .unwrap()
    }

    #[tokio::test]
    async fn chapters_open_in_order_and_carry_the_design_forward() {
        let app = app().await;
        let v = app.story().await.unwrap().unwrap();
        assert_eq!(
            v.chapters
                .iter()
                .map(|c| c.status.as_str())
                .collect::<Vec<_>>(),
            ["open", "locked"]
        );
        // Chapter 2 is locked until chapter 1 is solved.
        assert_eq!(
            app.problem_row("story--big").await.unwrap_err().code,
            AppErrorCode::ChapterLocked
        );
        // Chapter 1: the base changed (a tenth of the traffic), the story first in the brief.
        let (def, ref_cost) = app.problem_for_judging("story--small").await.unwrap();
        assert_eq!(def.nfr.peak_rps, 200.0);
        assert_eq!(ref_cost, 400.0);
        assert!(def.twists.is_empty());
        let brief = app.problem_brief("story--small").await.unwrap();
        assert!(
            brief.statement_en.starts_with("## Chapter 1: Small"),
            "{}",
            brief.statement_en
        );
        let design = crate::problems::tests::design();
        let j = crate::problems::judge_design(&def, &design, app.registry(), ref_cost);
        assert_eq!(j.verdict, ka_judge::Verdict::Accepted, "{j:?}");
        app.record_submission(&design, j, "2026-11-30")
            .await
            .unwrap();
        let v = app.story().await.unwrap().unwrap();
        assert_eq!(
            v.chapters
                .iter()
                .map(|c| c.status.as_str())
                .collect::<Vec<_>>(),
            ["solved", "open"]
        );
        assert_eq!(v.solved, 1);
        // Chapter 2 opens, starting from the chapter 1 design.
        let brief = app.problem_brief("story--big").await.unwrap();
        assert_eq!(brief.draft.map(|d| d.nodes.len()), Some(design.nodes.len()));
    }
}
