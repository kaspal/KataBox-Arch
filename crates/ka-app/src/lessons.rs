//! Lessons, practice and growing systems from `content.db` (ADR 0040). Everything here is for
//! reading and trying: nothing changes a score, a streak or what counts as solved.

use ka_core::lessons::{Blueprint, Cover, Lesson, LessonIndex, Task};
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
