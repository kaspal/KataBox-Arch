//! How far lessons, practice and growing systems are (migration 0013). Nothing here counts for a
//! score, a streak or what is solved.

use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::user::UserDb;
use crate::{Result, now_ms};

/// What a mark is about.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum LearnKind {
    Lesson,
    Task,
    Blueprint,
}

impl LearnKind {
    pub fn id(self) -> &'static str {
        match self {
            LearnKind::Lesson => "lesson",
            LearnKind::Task => "task",
            LearnKind::Blueprint => "blueprint",
        }
    }

    fn parse(s: &str) -> LearnKind {
        match s {
            "lesson" => LearnKind::Lesson,
            "task" => LearnKind::Task,
            // The table takes no other kind.
            _ => LearnKind::Blueprint,
        }
    }
}

/// One page's record; also a record of an export (v3).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LearnMark {
    pub kind: LearnKind,
    pub id: String,
    /// Where to go on: a lesson's step, a system's size (from 0).
    pub step: i64,
    /// The furthest one.
    pub reached: i64,
    /// First finished, UTC milliseconds.
    pub done_at: Option<i64>,
    /// The most right answers in its questions.
    pub best: Option<i64>,
    pub updated_at: i64,
}

pub(crate) const LEARNING: &str =
    "SELECT kind, id, step, reached, done_at, best, updated_at FROM learning";

pub(crate) fn mark_row(r: &sqlx::sqlite::SqliteRow) -> Result<LearnMark> {
    Ok(LearnMark {
        kind: LearnKind::parse(r.try_get("kind")?),
        id: r.try_get("id")?,
        step: r.try_get("step")?,
        reached: r.try_get("reached")?,
        done_at: r.try_get("done_at")?,
        best: r.try_get("best")?,
        updated_at: r.try_get("updated_at")?,
    })
}

/// Keeps the newer place and never loses progress: the furthest step, the first finish and the
/// best answers stay. Shared by marking and importing.
pub(crate) const PUT_MARK: &str =
    "INSERT INTO learning (kind, id, step, reached, done_at, best, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT (kind, id) DO UPDATE SET
       step = CASE WHEN excluded.updated_at >= updated_at THEN excluded.step ELSE step END,
       reached = max(reached, excluded.reached),
       done_at = min(coalesce(done_at, excluded.done_at), coalesce(excluded.done_at, done_at)),
       best = max(coalesce(best, excluded.best), coalesce(excluded.best, best)),
       updated_at = max(updated_at, excluded.updated_at)";

impl UserDb {
    /// Every page opened so far, the last one first.
    pub async fn learning(&self) -> Result<Vec<LearnMark>> {
        sqlx::query(&format!("{LEARNING} ORDER BY updated_at DESC, kind, id"))
            .fetch_all(&self.pool)
            .await?
            .iter()
            .map(mark_row)
            .collect()
    }

    /// Remember where a page is; `right` is the result of its questions, when they were done.
    pub async fn mark_learning(
        &self,
        kind: LearnKind,
        id: &str,
        step: u32,
        done: bool,
        right: Option<u32>,
    ) -> Result<LearnMark> {
        let now = now_ms();
        sqlx::query(PUT_MARK)
            .bind(kind.id())
            .bind(id)
            .bind(step)
            .bind(step)
            .bind(done.then_some(now))
            .bind(right)
            .bind(now)
            .execute(&self.pool)
            .await?;
        mark_row(
            &sqlx::query(&format!("{LEARNING} WHERE kind = ? AND id = ?"))
                .bind(kind.id())
                .bind(id)
                .fetch_one(&self.pool)
                .await?,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::temp_dir;

    #[tokio::test]
    async fn a_mark_moves_back_and_never_loses_what_was_done() {
        let db = UserDb::open(&temp_dir("learning").join("user.db"))
            .await
            .unwrap();
        let k = LearnKind::Lesson;
        db.mark_learning(k, "caching", 3, false, None)
            .await
            .unwrap();
        let back = db
            .mark_learning(k, "caching", 1, false, None)
            .await
            .unwrap();
        assert_eq!((back.step, back.reached, back.done_at), (1, 3, None));
        let done = db
            .mark_learning(k, "caching", 6, true, Some(2))
            .await
            .unwrap();
        assert!(done.done_at.is_some());
        let again = db
            .mark_learning(k, "caching", 0, false, Some(1))
            .await
            .unwrap();
        assert_eq!((again.step, again.reached), (0, 6));
        assert_eq!((again.done_at, again.best), (done.done_at, Some(2)));
        db.mark_learning(LearnKind::Task, "caching", 0, true, None)
            .await
            .unwrap();
        let all = db.learning().await.unwrap();
        assert_eq!(all.len(), 2, "a task and a lesson may share a name");
        db.close().await;
    }
}
