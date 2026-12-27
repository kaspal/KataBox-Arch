//! Lessons, practice and growing systems from `content.db` (ADR 0040). Everything here is for
//! reading and trying: nothing changes a score, a streak or what counts as solved.

use ka_core::lessons::{
    Blueprint, Cover, Lesson, LessonIndex, LessonQuestion, LessonTraffic, Task,
};
use ka_core::quiz::QuizQuestion;
use ka_store::{LearnKind, LearnMark};
use serde::de::DeserializeOwned;

use crate::{App, AppError, AppErrorCode, Result};

impl App {
    async fn lesson_doc<T: DeserializeOwned>(&self, kind: &str, id: &str) -> Result<T> {
        let row = self
            .content()?
            .doc(kind, id)
            .await
            .map_err(AppError::from)?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("{kind} {id}")))?;
        serde_json::from_str(&row.json)
            .map_err(|e| AppError::new(AppErrorCode::Internal, format!("content.db: {e}")))
    }

    /// Every lesson, task and blueprint by name, in the order of the modules.
    pub async fn lesson_index(&self) -> Result<LessonIndex> {
        self.lesson_doc("lesson_index", "all").await
    }

    /// The small pictures of a list: a module's lessons (`<module>`), all `modules`, or
    /// `fix`, `weak`, `finish`, `grow`.
    pub async fn lesson_covers(&self, list: &str) -> Result<Vec<Cover>> {
        self.lesson_doc("lesson_covers", list).await
    }

    pub async fn lesson(&self, id: &str) -> Result<Lesson> {
        self.lesson_doc("lesson", id).await
    }

    pub async fn lesson_task(&self, id: &str) -> Result<Task> {
        self.lesson_doc("task", id).await
    }

    pub async fn blueprint(&self, id: &str) -> Result<Blueprint> {
        self.lesson_doc("blueprint", id).await
    }

    /// The traffic a page's design was measured with (`caching/full`).
    pub(crate) async fn lesson_traffic(&self, run: &str) -> Result<LessonTraffic> {
        self.lesson_doc("lesson_run", run).await
    }

    /// How far every opened lesson, task and system is, the last one first.
    pub async fn learning(&self) -> Result<Vec<LearnMark>> {
        self.user.learning().await.map_err(AppError::from)
    }

    /// Remember the step of a lesson or the size of a system, and whether it was finished;
    /// `right` counts the right answers once its questions were done. Only places and numbers
    /// the content has are taken.
    pub async fn mark_learning(
        &self,
        kind: LearnKind,
        id: &str,
        step: u32,
        done: bool,
        right: Option<u32>,
    ) -> Result<LearnMark> {
        let (places, questions) = match kind {
            LearnKind::Lesson => {
                let l = self.lesson(id).await?;
                (l.steps.len(), l.quiz.len())
            }
            LearnKind::Task => (1, self.lesson_task(id).await?.questions.len()),
            LearnKind::Blueprint => (self.blueprint(id).await?.sizes.len(), 0),
        };
        if step as usize >= places || right.is_some_and(|r| r as usize > questions) {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                format!("{id} has {places} steps and {questions} questions"),
            ));
        }
        self.user
            .mark_learning(kind, id, step, done, right)
            .await
            .map_err(AppError::from)
    }

    /// The questions of a lesson or of a quick check, for the review queue. Their texts are in
    /// English and Spanish.
    pub(crate) async fn lesson_questions(
        &self,
        kind: LearnKind,
        id: &str,
    ) -> Result<Vec<QuizQuestion>> {
        let questions = match kind {
            LearnKind::Lesson => self.lesson(id).await?.quiz,
            _ => self.lesson_task(id).await?.questions,
        };
        Ok(questions.into_iter().map(quiz_question).collect())
    }
}

fn quiz_question(q: LessonQuestion) -> QuizQuestion {
    let (options, options_es) = q.options.into_iter().map(|o| (o.en, o.es)).unzip();
    QuizQuestion {
        q: q.q.en,
        q_es: q.q.es,
        q_pt: None,
        options,
        options_es,
        options_pt: Vec::new(),
        answer: q.answer as u32,
        why: q.why.en,
        why_es: q.why.es,
        why_pt: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;

    #[tokio::test]
    async fn pages_open_by_name_and_unknown_ones_are_not_found() {
        let dir = temp_dir("lessons");
        let text = std::fs::read_to_string(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../content/lessons/lessons/caching.json"
        ))
        .unwrap();
        let content = dir.join("content.db");
        let row = |kind: &str, id: &str, json: &str| ka_store::DocRow {
            kind: kind.into(),
            id: id.into(),
            json: json.into(),
        };
        ka_store::write_content(
            &content,
            &ka_store::ContentData {
                docs: vec![
                    row("lesson", "caching", &text),
                    row(
                        "lesson_index",
                        "all",
                        r#"{"modules":[],"lessons":[],"tasks":[],"blueprints":[]}"#,
                    ),
                    row("lesson_covers", "fix", "[]"),
                    row(
                        "lesson_run",
                        "caching/full",
                        r#"{"scenario":{"peak_rps":50,"duration_s":30,"request_types":[{"id":"menu","share":1,"route":["edge?","compute"]}]},"seed":7}"#,
                    ),
                ],
                ..Default::default()
            },
        )
        .await
        .unwrap();
        let app = App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: Some(content),
            packs_dir: None,
        })
        .await
        .unwrap();
        assert_eq!(app.lesson("caching").await.unwrap().title.en, "Caching");
        assert!(app.lesson_index().await.unwrap().lessons.is_empty());
        assert!(app.lesson_covers("fix").await.unwrap().is_empty());

        // Where it is, and what the content doesn't have is refused.
        let l = app.lesson("caching").await.unwrap();
        let (k, last) = (LearnKind::Lesson, l.steps.len() as u32 - 1);
        let m = app.mark_learning(k, "caching", last, true, None).await;
        assert!(m.unwrap().done_at.is_some());
        for (id, step, right) in [
            ("caching", last + 1, None),
            ("caching", 0, Some(l.quiz.len() as u32 + 1)),
        ] {
            let e = app.mark_learning(k, id, step, false, right).await;
            assert_eq!(e.unwrap_err().code, AppErrorCode::InvalidInput);
        }
        let gone = app.mark_learning(k, "gone", 0, false, None).await;
        assert_eq!(gone.unwrap_err().code, AppErrorCode::NotFound);
        assert_eq!(app.learning().await.unwrap().len(), 1);

        // The Sandbox can play a design with the traffic it was measured with.
        let run = |lesson: &str| crate::RunRequest {
            preset: crate::SandboxPreset::Normal,
            problem: None,
            lesson: Some(lesson.into()),
            loss: None,
            speed: 1.0,
            chaos: Vec::new(),
            start_s: 0.0,
            duration_s: None,
        };
        struct Drop;
        impl crate::live::FrameSink for Drop {
            fn send(&mut self, _: Vec<u8>) -> bool {
                true
            }
        }
        let design = crate::kbarch::tests::sample();
        let info = app.start_run(&design, run("caching/full"), Drop).await;
        let info = info.unwrap();
        assert_eq!(info.request_types, ["menu"]);
        assert_eq!(info.duration_s, 30.0);
        app.control_run(info.run_id, crate::RunControl::Stop)
            .unwrap();
        let gone = app.start_run(&design, run("caching/gone"), Drop).await;
        assert_eq!(gone.unwrap_err().code, AppErrorCode::NotFound);

        // A missed question comes back tomorrow, like every other quiz question; reading and
        // answering change neither the streak nor what is solved.
        let q = &l.quiz[0];
        let wrong = u32::from(q.answer == 0);
        let r = app
            .answer_quiz("lesson:caching:1", wrong, "2026-12-26")
            .await
            .unwrap();
        assert!(!r.correct && r.why == q.why.en);
        let due = app.reviews_due("2026-12-27", 10).await.unwrap();
        assert_eq!(due.len(), 1);
        assert_eq!((&due[0].id[..], &due[0].q), ("lesson:caching:1", &q.q.en));
        assert_eq!(app.daily_streak("2026-12-26").await.unwrap(), 0);
        assert!(app.user.problem_statuses().await.unwrap().is_empty());
        for missing in [
            app.lesson("gone").await.map(|_| ()),
            app.lesson_task("caching").await.map(|_| ()),
            app.blueprint("gone").await.map(|_| ()),
            app.lesson_covers("gone").await.map(|_| ()),
        ] {
            assert_eq!(missing.unwrap_err().code, AppErrorCode::NotFound);
        }
    }
}
