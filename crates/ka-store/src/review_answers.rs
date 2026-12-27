//! What the user answered to a reviewer's questions (migration 0014, ADR 0041). Nothing here
//! counts for a score, a badge or what is solved.

use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::user::UserDb;
use crate::{Result, StoreError, now_ms};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum ReviewAnswer {
    /// The answer to a problem's own question was opened.
    Read,
    /// "Add a second one", or "Add a load balancer".
    Add,
    /// "My hosting does this."
    Hosting,
    /// "I accept the risk."
    Risk,
    /// "I forgot it."
    Forgot,
}

impl ReviewAnswer {
    pub fn id(self) -> &'static str {
        match self {
            ReviewAnswer::Read => "read",
            ReviewAnswer::Add => "add",
            ReviewAnswer::Hosting => "hosting",
            ReviewAnswer::Risk => "risk",
            ReviewAnswer::Forgot => "forgot",
        }
    }

    fn parse(s: &str) -> Result<ReviewAnswer> {
        [
            ReviewAnswer::Read,
            ReviewAnswer::Add,
            ReviewAnswer::Hosting,
            ReviewAnswer::Risk,
            ReviewAnswer::Forgot,
        ]
        .into_iter()
        .find(|a| a.id() == s)
        .ok_or_else(|| StoreError::Corrupt(format!("review answer {s:?}")))
    }
}

/// One answered question; also a record of an export (v4).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReviewAnswerRec {
    pub problem_id: String,
    /// The design's fingerprint; empty for the problem's own questions.
    pub design: String,
    pub question: String,
    pub answer: ReviewAnswer,
    pub updated_at: i64,
}

pub(crate) const ANSWERS: &str =
    "SELECT problem_id, design, question, answer, updated_at FROM review_answers";

pub(crate) fn answer_row(r: &sqlx::sqlite::SqliteRow) -> Result<ReviewAnswerRec> {
    Ok(ReviewAnswerRec {
        problem_id: r.try_get("problem_id")?,
        design: r.try_get("design")?,
        question: r.try_get("question")?,
        answer: ReviewAnswer::parse(r.try_get("answer")?)?,
        updated_at: r.try_get("updated_at")?,
    })
}

/// The newer answer stays. Shared by answering and importing.
pub(crate) const PUT_ANSWER: &str =
    "INSERT INTO review_answers (problem_id, design, question, answer, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT (problem_id, design, question) DO UPDATE SET
       answer = excluded.answer, updated_at = excluded.updated_at
     WHERE excluded.updated_at >= updated_at";

impl UserDb {
    /// The answers for one design of a problem, and for the problem's own questions.
    pub async fn review_answers(
        &self,
        problem_id: &str,
        design: &str,
    ) -> Result<Vec<ReviewAnswerRec>> {
        sqlx::query(&format!(
            "{ANSWERS} WHERE problem_id = ? AND design IN (?, '') ORDER BY question"
        ))
        .bind(problem_id)
        .bind(design)
        .fetch_all(&self.pool)
        .await?
        .iter()
        .map(answer_row)
        .collect()
    }

    /// Remember an answer, or (`None`) open the question again.
    pub async fn set_review_answer(
        &self,
        problem_id: &str,
        design: &str,
        question: &str,
        answer: Option<ReviewAnswer>,
    ) -> Result<()> {
        match answer {
            Some(a) => {
                sqlx::query(PUT_ANSWER)
                    .bind(problem_id)
                    .bind(design)
                    .bind(question)
                    .bind(a.id())
                    .bind(now_ms())
                    .execute(&self.pool)
                    .await?;
            }
            None => {
                sqlx::query(
                    "DELETE FROM review_answers WHERE problem_id = ? AND design = ? AND question = ?",
                )
                .bind(problem_id)
                .bind(design)
                .bind(question)
                .execute(&self.pool)
                .await?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::temp_dir;

    #[tokio::test]
    async fn an_answer_is_kept_changed_and_taken_back() {
        let db = UserDb::open(&temp_dir("answers").join("user.db"))
            .await
            .unwrap();
        let put = |d: &'static str, q: &'static str, a| db.set_review_answer("url", d, q, a);
        put("abc", "off:lb", Some(ReviewAnswer::Risk))
            .await
            .unwrap();
        put("", "ask:same-code", Some(ReviewAnswer::Read))
            .await
            .unwrap();
        put("other", "off:lb", Some(ReviewAnswer::Add))
            .await
            .unwrap();
        put("abc", "off:lb", Some(ReviewAnswer::Hosting))
            .await
            .unwrap();
        let got = |v: Vec<ReviewAnswerRec>| {
            v.into_iter()
                .map(|a| (a.question, a.answer))
                .collect::<Vec<_>>()
        };
        // This design's and the problem's own, not another design's.
        assert_eq!(
            got(db.review_answers("url", "abc").await.unwrap()),
            [
                ("ask:same-code".to_owned(), ReviewAnswer::Read),
                ("off:lb".to_owned(), ReviewAnswer::Hosting)
            ]
        );
        put("abc", "off:lb", None).await.unwrap();
        assert_eq!(db.review_answers("url", "abc").await.unwrap().len(), 1);
        assert!(db.review_answers("else", "abc").await.unwrap().is_empty());
    }
}
