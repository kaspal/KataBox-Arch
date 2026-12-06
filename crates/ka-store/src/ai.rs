//! A9 AI review history (migration 0012, ADR 0033): cached reviews and explanations, follow-up
//! threads, AI interviews with their turns, and the token counter. No API key is ever stored.

use sqlx::Row;
use sqlx::sqlite::SqliteRow;

use crate::user::UserDb;
use crate::{Result, now_ms};

/// A cached review or explanation.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiResponseRow {
    pub id: i64,
    pub cache_key: String,
    pub feature: String,
    pub provider: String,
    pub model: String,
    pub prompt_version: i64,
    pub problem_id: Option<String>,
    pub design_hash: String,
    pub run_ref: Option<String>,
    pub lang: String,
    /// Validated output JSON.
    pub output: String,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub created_at: i64,
}

/// A new response to cache (everything but the id and time).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAiResponse<'a> {
    pub cache_key: &'a str,
    pub feature: &'a str,
    pub provider: &'a str,
    pub model: &'a str,
    pub prompt_version: i64,
    pub problem_id: Option<&'a str>,
    pub design_hash: &'a str,
    pub run_ref: Option<&'a str>,
    pub lang: &'a str,
    pub output: &'a str,
    pub input_tokens: i64,
    pub output_tokens: i64,
}

/// One turn of a follow-up thread or an interview.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiTurnRow {
    pub n: i64,
    /// `user` or `ai`.
    pub role: String,
    /// The user's words, or the model's validated JSON.
    pub text: String,
    pub created_at: i64,
    /// Interviews only.
    pub phase: Option<String>,
    pub highlight: Option<String>,
    pub design_hash: Option<String>,
    pub design: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiInterviewRow {
    pub id: i64,
    pub problem_id: String,
    pub provider: String,
    pub model: String,
    pub lang: String,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub paused_ms: i64,
    /// JSON list of [from, to] pause times.
    pub pauses: String,
    pub phase: String,
    pub submission_id: Option<i64>,
    pub debrief: Option<String>,
    pub input_tokens: i64,
    pub output_tokens: i64,
}

/// Changes to an interview after a turn, a pause or the end.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct AiInterviewUpdate<'a> {
    pub phase: Option<&'a str>,
    pub paused_ms: Option<i64>,
    pub pauses: Option<&'a str>,
    pub ended_at: Option<i64>,
    pub submission_id: Option<i64>,
    pub debrief: Option<&'a str>,
    pub add_input_tokens: i64,
    pub add_output_tokens: i64,
}

/// Tokens used so far with one provider and model.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiUsageRow {
    pub provider: String,
    pub model: String,
    pub requests: i64,
    pub input_tokens: i64,
    pub output_tokens: i64,
}

const RESPONSE_COLS: &str = "id, cache_key, feature, provider, model, prompt_version, problem_id, design_hash, run_ref, lang, output, input_tokens, output_tokens, created_at";
const INTERVIEW_COLS: &str = "id, problem_id, provider, model, lang, started_at, ended_at, paused_ms, pauses, phase, submission_id, debrief, input_tokens, output_tokens";

fn response(r: &SqliteRow) -> Result<AiResponseRow> {
    Ok(AiResponseRow {
        id: r.try_get("id")?,
        cache_key: r.try_get("cache_key")?,
        feature: r.try_get("feature")?,
        provider: r.try_get("provider")?,
        model: r.try_get("model")?,
        prompt_version: r.try_get("prompt_version")?,
        problem_id: r.try_get("problem_id")?,
        design_hash: r.try_get("design_hash")?,
        run_ref: r.try_get("run_ref")?,
        lang: r.try_get("lang")?,
        output: r.try_get("output")?,
        input_tokens: r.try_get("input_tokens")?,
        output_tokens: r.try_get("output_tokens")?,
        created_at: r.try_get("created_at")?,
    })
}

fn interview(r: &SqliteRow) -> Result<AiInterviewRow> {
    Ok(AiInterviewRow {
        id: r.try_get("id")?,
        problem_id: r.try_get("problem_id")?,
        provider: r.try_get("provider")?,
        model: r.try_get("model")?,
        lang: r.try_get("lang")?,
        started_at: r.try_get("started_at")?,
        ended_at: r.try_get("ended_at")?,
        paused_ms: r.try_get("paused_ms")?,
        pauses: r.try_get("pauses")?,
        phase: r.try_get("phase")?,
        submission_id: r.try_get("submission_id")?,
        debrief: r.try_get("debrief")?,
        input_tokens: r.try_get("input_tokens")?,
        output_tokens: r.try_get("output_tokens")?,
    })
}

impl UserDb {
    pub async fn ai_response_by_key(&self, cache_key: &str) -> Result<Option<AiResponseRow>> {
        let row = sqlx::query(&format!(
            "SELECT {RESPONSE_COLS} FROM ai_responses WHERE cache_key = ?"
        ))
        .bind(cache_key)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(response).transpose()
    }

    pub async fn ai_response(&self, id: i64) -> Result<Option<AiResponseRow>> {
        let row = sqlx::query(&format!(
            "SELECT {RESPONSE_COLS} FROM ai_responses WHERE id = ?"
        ))
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(response).transpose()
    }

    /// The newest response of a feature for this problem (or the Sandbox) and design.
    pub async fn ai_latest_response(
        &self,
        feature: &str,
        problem_id: Option<&str>,
        design_hash: &str,
    ) -> Result<Option<AiResponseRow>> {
        let row = sqlx::query(&format!(
            "SELECT {RESPONSE_COLS} FROM ai_responses WHERE feature = ? AND problem_id IS ? AND design_hash = ?
             ORDER BY created_at DESC, id DESC LIMIT 1"
        ))
        .bind(feature)
        .bind(problem_id)
        .bind(design_hash)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(response).transpose()
    }

    /// Caches a response. "Review again" replaces the row with the same key (keeping its id)
    /// and drops its follow-up threads, which were about the old questions.
    pub async fn put_ai_response(&self, r: &NewAiResponse<'_>) -> Result<i64> {
        let mut tx = self.pool.begin().await?;
        let old: Option<i64> =
            sqlx::query_scalar("SELECT id FROM ai_responses WHERE cache_key = ?")
                .bind(r.cache_key)
                .fetch_optional(&mut *tx)
                .await?;
        let id = match old {
            Some(id) => {
                sqlx::query("DELETE FROM ai_threads WHERE response_id = ?").bind(id).execute(&mut *tx).await?;
                sqlx::query(
                    "UPDATE ai_responses SET output = ?, input_tokens = ?, output_tokens = ?, created_at = ? WHERE id = ?",
                )
                .bind(r.output)
                .bind(r.input_tokens)
                .bind(r.output_tokens)
                .bind(now_ms())
                .bind(id)
                .execute(&mut *tx)
                .await?;
                id
            }
            None => sqlx::query(
                "INSERT INTO ai_responses (cache_key, feature, provider, model, prompt_version, problem_id, design_hash, run_ref, lang, output, input_tokens, output_tokens, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(r.cache_key)
            .bind(r.feature)
            .bind(r.provider)
            .bind(r.model)
            .bind(r.prompt_version)
            .bind(r.problem_id)
            .bind(r.design_hash)
            .bind(r.run_ref)
            .bind(r.lang)
            .bind(r.output)
            .bind(r.input_tokens)
            .bind(r.output_tokens)
            .bind(now_ms())
            .execute(&mut *tx)
            .await?
            .last_insert_rowid(),
        };
        tx.commit().await?;
        Ok(id)
    }

    /// A follow-up thread's turns, oldest first (empty when it hasn't started).
    pub async fn ai_thread_turns(&self, response_id: i64, question: i64) -> Result<Vec<AiTurnRow>> {
        let rows = sqlx::query(
            "SELECT t.n, t.role, t.text, t.created_at FROM ai_thread_turns t JOIN ai_threads h ON h.id = t.thread_id
             WHERE h.response_id = ? AND h.question = ? ORDER BY t.n",
        )
        .bind(response_id)
        .bind(question)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(AiTurnRow {
                    n: r.try_get("n")?,
                    role: r.try_get("role")?,
                    text: r.try_get("text")?,
                    created_at: r.try_get("created_at")?,
                    phase: None,
                    highlight: None,
                    design_hash: None,
                    design: None,
                })
            })
            .collect()
    }

    /// Appends turns to a thread (creating it), in one transaction. The table's check refuses a
    /// seventh turn; callers check the cap first.
    pub async fn push_ai_thread_turns(
        &self,
        response_id: i64,
        question: i64,
        turns: &[(&str, &str)],
    ) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "INSERT OR IGNORE INTO ai_threads (response_id, question, created_at) VALUES (?, ?, ?)",
        )
        .bind(response_id)
        .bind(question)
        .bind(now_ms())
        .execute(&mut *tx)
        .await?;
        let thread: i64 =
            sqlx::query_scalar("SELECT id FROM ai_threads WHERE response_id = ? AND question = ?")
                .bind(response_id)
                .bind(question)
                .fetch_one(&mut *tx)
                .await?;
        let mut n: i64 = sqlx::query_scalar(
            "SELECT COALESCE(MAX(n), 0) FROM ai_thread_turns WHERE thread_id = ?",
        )
        .bind(thread)
        .fetch_one(&mut *tx)
        .await?;
        for (role, text) in turns {
            n += 1;
            sqlx::query("INSERT INTO ai_thread_turns (thread_id, n, role, text, created_at) VALUES (?, ?, ?, ?, ?)")
                .bind(thread)
                .bind(n)
                .bind(role)
                .bind(text)
                .bind(now_ms())
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await?;
        Ok(())
    }

    pub async fn create_ai_interview(
        &self,
        problem_id: &str,
        provider: &str,
        model: &str,
        lang: &str,
        phase: &str,
    ) -> Result<i64> {
        let r = sqlx::query("INSERT INTO ai_interviews (problem_id, provider, model, lang, started_at, phase) VALUES (?, ?, ?, ?, ?, ?)")
            .bind(problem_id)
            .bind(provider)
            .bind(model)
            .bind(lang)
            .bind(now_ms())
            .bind(phase)
            .execute(&self.pool)
            .await?;
        Ok(r.last_insert_rowid())
    }

    pub async fn ai_interview(&self, id: i64) -> Result<Option<AiInterviewRow>> {
        let row = sqlx::query(&format!(
            "SELECT {INTERVIEW_COLS} FROM ai_interviews WHERE id = ?"
        ))
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(interview).transpose()
    }

    /// Every AI interview, newest first.
    pub async fn ai_interviews(&self) -> Result<Vec<AiInterviewRow>> {
        let rows = sqlx::query(&format!(
            "SELECT {INTERVIEW_COLS} FROM ai_interviews ORDER BY started_at DESC, id DESC"
        ))
        .fetch_all(&self.pool)
        .await?;
        rows.iter().map(interview).collect()
    }

    pub async fn update_ai_interview(&self, id: i64, u: &AiInterviewUpdate<'_>) -> Result<()> {
        sqlx::query(
            "UPDATE ai_interviews SET phase = COALESCE(?, phase), paused_ms = COALESCE(?, paused_ms), pauses = COALESCE(?, pauses),
             ended_at = COALESCE(?, ended_at), submission_id = COALESCE(?, submission_id), debrief = COALESCE(?, debrief),
             input_tokens = input_tokens + ?, output_tokens = output_tokens + ? WHERE id = ?",
        )
        .bind(u.phase)
        .bind(u.paused_ms)
        .bind(u.pauses)
        .bind(u.ended_at)
        .bind(u.submission_id)
        .bind(u.debrief)
        .bind(u.add_input_tokens)
        .bind(u.add_output_tokens)
        .bind(id)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn ai_interview_turns(&self, id: i64) -> Result<Vec<AiTurnRow>> {
        let rows = sqlx::query(
            "SELECT n, role, phase, text, highlight, design_hash, design, created_at FROM ai_interview_turns WHERE interview_id = ? ORDER BY n",
        )
        .bind(id)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(AiTurnRow {
                    n: r.try_get("n")?,
                    role: r.try_get("role")?,
                    text: r.try_get("text")?,
                    created_at: r.try_get("created_at")?,
                    phase: r.try_get("phase")?,
                    highlight: r.try_get("highlight")?,
                    design_hash: r.try_get("design_hash")?,
                    design: r.try_get("design")?,
                })
            })
            .collect()
    }

    /// Appends one interview turn and returns its number.
    #[allow(clippy::too_many_arguments)]
    pub async fn push_ai_interview_turn(
        &self,
        id: i64,
        role: &str,
        phase: &str,
        text: &str,
        highlight: &str,
        design_hash: Option<&str>,
        design: Option<&str>,
    ) -> Result<i64> {
        let mut tx = self.pool.begin().await?;
        let n: i64 = sqlx::query_scalar(
            "SELECT COALESCE(MAX(n), 0) + 1 FROM ai_interview_turns WHERE interview_id = ?",
        )
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;
        sqlx::query(
            "INSERT INTO ai_interview_turns (interview_id, n, role, phase, text, highlight, design_hash, design, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(id)
        .bind(n)
        .bind(role)
        .bind(phase)
        .bind(text)
        .bind(highlight)
        .bind(design_hash)
        .bind(design)
        .bind(now_ms())
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        Ok(n)
    }

    /// Adds one request's tokens to the running counter.
    pub async fn add_ai_usage(
        &self,
        provider: &str,
        model: &str,
        input_tokens: i64,
        output_tokens: i64,
    ) -> Result<()> {
        sqlx::query(
            "INSERT INTO ai_usage (provider, model, requests, input_tokens, output_tokens) VALUES (?, ?, 1, ?, ?)
             ON CONFLICT (provider, model) DO UPDATE SET requests = requests + 1,
               input_tokens = input_tokens + excluded.input_tokens, output_tokens = output_tokens + excluded.output_tokens",
        )
        .bind(provider)
        .bind(model)
        .bind(input_tokens)
        .bind(output_tokens)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn ai_usage(&self) -> Result<Vec<AiUsageRow>> {
        let rows = sqlx::query("SELECT provider, model, requests, input_tokens, output_tokens FROM ai_usage ORDER BY provider, model")
            .fetch_all(&self.pool)
            .await?;
        rows.iter()
            .map(|r| {
                Ok(AiUsageRow {
                    provider: r.try_get("provider")?,
                    model: r.try_get("model")?,
                    requests: r.try_get("requests")?,
                    input_tokens: r.try_get("input_tokens")?,
                    output_tokens: r.try_get("output_tokens")?,
                })
            })
            .collect()
    }

    /// Clear AI history: reviews, explanations, threads and interviews. The token counter stays
    /// (it's what was spent, not history), and the key is in the keychain, untouched.
    pub async fn clear_ai_history(&self) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        for t in [
            "ai_thread_turns",
            "ai_threads",
            "ai_responses",
            "ai_interview_turns",
            "ai_interviews",
        ] {
            sqlx::query(&format!("DELETE FROM {t}"))
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use crate::testutil::temp_dir;
    use crate::user::UserDb;

    use super::*;

    async fn db() -> UserDb {
        UserDb::open(&temp_dir("ai").join("user.db")).await.unwrap()
    }

    fn new<'a>(key: &'a str, output: &'a str) -> NewAiResponse<'a> {
        NewAiResponse {
            cache_key: key,
            feature: "review",
            provider: "anthropic",
            model: "claude-sonnet-5-5",
            prompt_version: 1,
            problem_id: Some("url-shortener"),
            design_hash: "h",
            run_ref: Some("sub:1"),
            lang: "en",
            output,
            input_tokens: 10,
            output_tokens: 5,
        }
    }

    #[tokio::test]
    async fn responses_cache_and_review_again_replaces_in_place() {
        let db = db().await;
        let id = db.put_ai_response(&new("k", "{\"v\":1}")).await.unwrap();
        db.push_ai_thread_turns(id, 0, &[("user", "Why?"), ("ai", "{\"answer\":\"x\"}")])
            .await
            .unwrap();
        assert_eq!(db.ai_thread_turns(id, 0).await.unwrap().len(), 2);
        let again = db.put_ai_response(&new("k", "{\"v\":2}")).await.unwrap();
        assert_eq!(again, id);
        assert_eq!(
            db.ai_response_by_key("k").await.unwrap().unwrap().output,
            "{\"v\":2}"
        );
        assert!(db.ai_thread_turns(id, 0).await.unwrap().is_empty());
        let latest = db
            .ai_latest_response("review", Some("url-shortener"), "h")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(latest.id, id);
        assert!(
            db.ai_latest_response("review", None, "h")
                .await
                .unwrap()
                .is_none()
        );
    }

    #[tokio::test]
    async fn a_thread_holds_at_most_six_turns() {
        let db = db().await;
        let id = db.put_ai_response(&new("k", "{}")).await.unwrap();
        for _ in 0..3 {
            db.push_ai_thread_turns(id, 1, &[("user", "q"), ("ai", "{}")])
                .await
                .unwrap();
        }
        assert!(
            db.push_ai_thread_turns(id, 1, &[("user", "q7")])
                .await
                .is_err()
        );
        assert_eq!(db.ai_thread_turns(id, 1).await.unwrap().len(), 6);
    }

    #[tokio::test]
    async fn interviews_turns_usage_and_clear() {
        let db = db().await;
        let iv = db
            .create_ai_interview(
                "pastebin",
                "anthropic",
                "claude-haiku-5-5",
                "es",
                "requirements",
            )
            .await
            .unwrap();
        assert_eq!(
            db.push_ai_interview_turn(
                iv,
                "ai",
                "requirements",
                "{\"say\":\"Hola\"}",
                "[]",
                None,
                None
            )
            .await
            .unwrap(),
            1
        );
        assert_eq!(
            db.push_ai_interview_turn(
                iv,
                "user",
                "requirements",
                "Lectores",
                "[]",
                Some("h"),
                Some("{}")
            )
            .await
            .unwrap(),
            2
        );
        db.update_ai_interview(
            iv,
            &AiInterviewUpdate {
                phase: Some("design"),
                paused_ms: Some(5000),
                add_input_tokens: 100,
                ..Default::default()
            },
        )
        .await
        .unwrap();
        db.update_ai_interview(
            iv,
            &AiInterviewUpdate {
                add_input_tokens: 50,
                ended_at: Some(9),
                ..Default::default()
            },
        )
        .await
        .unwrap();
        let row = db.ai_interview(iv).await.unwrap().unwrap();
        assert_eq!(
            (
                row.phase.as_str(),
                row.paused_ms,
                row.input_tokens,
                row.ended_at
            ),
            ("design", 5000, 150, Some(9))
        );
        assert_eq!(
            db.ai_interview_turns(iv).await.unwrap()[1]
                .design_hash
                .as_deref(),
            Some("h")
        );
        db.add_ai_usage("anthropic", "m", 10, 2).await.unwrap();
        db.add_ai_usage("anthropic", "m", 5, 1).await.unwrap();
        let u = db.ai_usage().await.unwrap();
        assert_eq!(
            (u[0].requests, u[0].input_tokens, u[0].output_tokens),
            (2, 15, 3)
        );
        db.put_ai_response(&new("k", "{}")).await.unwrap();
        db.clear_ai_history().await.unwrap();
        assert!(db.ai_interviews().await.unwrap().is_empty());
        assert!(db.ai_response_by_key("k").await.unwrap().is_none());
        assert_eq!(
            db.ai_usage().await.unwrap().len(),
            1,
            "the counter survives Clear AI history"
        );
    }
}
