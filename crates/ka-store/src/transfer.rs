//! Progress export and import (U3, ADR 0015): every user.db record that is about the user's
//! practice, as plain data, and a merge that keeps the newer record and never loses progress.
//! Recent files and installed packs stay on this machine (paths and files that don't travel).
//! Which settings travel is the caller's choice (`ka-app` allow-lists them).

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::Result;
use crate::learning::{LEARNING, LearnMark, PUT_MARK, mark_row};
use crate::review_answers::{ANSWERS, PUT_ANSWER, ReviewAnswerRec, answer_row};
use crate::strict::{STRICT, StrictRec, strict_row};
use crate::user::UserDb;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SettingRec {
    pub key: String,
    /// The setting's JSON value.
    pub value: serde_json::Value,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SubmissionRec {
    pub problem_id: String,
    pub created_at: i64,
    /// The `.kbarch` JSON, as text.
    pub design: String,
    pub verdict: String,
    pub score: i64,
    pub correctness: i64,
    pub cost_score: i64,
    pub latency_score: i64,
    pub cost_usd: f64,
    pub p95_ms: f64,
    /// The judgement JSON, as text.
    pub results: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StatusRec {
    pub problem_id: String,
    pub status: String,
    pub best_score: i64,
    pub first_solved_at: Option<i64>,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DraftRec {
    pub problem_id: String,
    pub design: String,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HintRec {
    pub problem_id: String,
    pub tier: i64,
    pub at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RunRec {
    pub problem_id: String,
    pub at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReadRec {
    pub kind: String,
    pub id: String,
    pub at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EstimateRec {
    pub problem_id: String,
    pub drill_id: String,
    pub answer: f64,
    pub ok: bool,
    pub at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct QuizRec {
    pub question_id: String,
    pub correct: bool,
    pub day: String,
    pub at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReviewCardRec {
    pub question_id: String,
    pub step: i64,
    pub lapses: i64,
    pub due_on: String,
    pub last_on: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ChallengeRec {
    pub problem_id: String,
    pub best_cost: Option<f64>,
    pub solved_at: Option<i64>,
    pub attempts: i64,
}

/// One turn of an exported follow-up thread or interview.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiTurnRec {
    /// `user` or `ai`.
    pub role: String,
    pub text: String,
    pub created_at: i64,
    /// Interview turns only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub phase: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub highlight: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiThreadRec {
    pub question: i64,
    pub turns: Vec<AiTurnRec>,
}

/// A cached AI review or explanation with its follow-up threads (export v2, A9).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiResponseRec {
    pub cache_key: String,
    pub feature: String,
    pub provider: String,
    pub model: String,
    pub prompt_version: i64,
    pub problem_id: Option<String>,
    pub design_hash: String,
    pub run_ref: Option<String>,
    pub lang: String,
    pub output: String,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub created_at: i64,
    #[serde(default)]
    pub threads: Vec<AiThreadRec>,
}

/// An AI interview with its turns (export v2, A9). The submission id stays behind: it only
/// means something on the machine that made it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiInterviewRec {
    pub problem_id: String,
    pub provider: String,
    pub model: String,
    pub lang: String,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub paused_ms: i64,
    pub pauses: String,
    pub phase: String,
    pub debrief: Option<String>,
    pub input_tokens: i64,
    pub output_tokens: i64,
    #[serde(default)]
    pub turns: Vec<AiTurnRec>,
}

/// Everything an export holds. Every section may be missing (an empty list).
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExportData {
    #[serde(default)]
    pub settings: Vec<SettingRec>,
    #[serde(default)]
    pub submissions: Vec<SubmissionRec>,
    #[serde(default)]
    pub statuses: Vec<StatusRec>,
    #[serde(default)]
    pub drafts: Vec<DraftRec>,
    #[serde(default)]
    pub hints: Vec<HintRec>,
    #[serde(default)]
    pub runs: Vec<RunRec>,
    #[serde(default)]
    pub activity_days: Vec<String>,
    #[serde(default)]
    pub reads: Vec<ReadRec>,
    #[serde(default)]
    pub estimates: Vec<EstimateRec>,
    #[serde(default)]
    pub quiz_attempts: Vec<QuizRec>,
    #[serde(default)]
    pub review_cards: Vec<ReviewCardRec>,
    #[serde(default)]
    pub challenges: Vec<ChallengeRec>,
    /// AI reviews and explanations (export v2).
    #[serde(default)]
    pub ai_responses: Vec<AiResponseRec>,
    /// AI interviews (export v2).
    #[serde(default)]
    pub ai_interviews: Vec<AiInterviewRec>,
    /// Lessons, practice and growing systems (export v3).
    #[serde(default)]
    pub learning: Vec<LearnMark>,
    /// Answers to a reviewer's questions (export v4).
    #[serde(default)]
    pub review_answers: Vec<ReviewAnswerRec>,
    /// Strict mode passed, and its tries (export v4).
    #[serde(default)]
    pub strict: Vec<StrictRec>,
}

/// What a merge did, per section: added, updated (the file's record was newer or better) and
/// unchanged (this machine's was as new or newer).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct MergeStats {
    pub added: u64,
    pub updated: u64,
    pub unchanged: u64,
}

impl UserDb {
    /// Every exportable record; settings only where `keep_setting(key)`.
    pub async fn export_all(&self, keep_setting: impl Fn(&str) -> bool) -> Result<ExportData> {
        let p = &self.pool;
        let mut d = ExportData::default();
        for r in sqlx::query("SELECT key, value, updated_at FROM settings ORDER BY key")
            .fetch_all(p)
            .await?
        {
            let key: String = r.try_get("key")?;
            if !keep_setting(&key) {
                continue;
            }
            let value: String = r.try_get("value")?;
            d.settings.push(SettingRec {
                key,
                value: serde_json::from_str(&value)?,
                updated_at: r.try_get("updated_at")?,
            });
        }
        for r in sqlx::query(
            "SELECT problem_id, created_at, design, verdict, score, correctness, cost_score,
             latency_score, cost_usd, p95_ms, results FROM submissions ORDER BY created_at, id",
        )
        .fetch_all(p)
        .await?
        {
            d.submissions.push(SubmissionRec {
                problem_id: r.try_get("problem_id")?,
                created_at: r.try_get("created_at")?,
                design: r.try_get("design")?,
                verdict: r.try_get("verdict")?,
                score: r.try_get("score")?,
                correctness: r.try_get("correctness")?,
                cost_score: r.try_get("cost_score")?,
                latency_score: r.try_get("latency_score")?,
                cost_usd: r.try_get("cost_usd")?,
                p95_ms: r.try_get("p95_ms")?,
                results: r.try_get("results")?,
            });
        }
        for r in sqlx::query(
            "SELECT problem_id, status, best_score, first_solved_at, updated_at
             FROM problem_status ORDER BY problem_id",
        )
        .fetch_all(p)
        .await?
        {
            d.statuses.push(StatusRec {
                problem_id: r.try_get("problem_id")?,
                status: r.try_get("status")?,
                best_score: r.try_get("best_score")?,
                first_solved_at: r.try_get("first_solved_at")?,
                updated_at: r.try_get("updated_at")?,
            });
        }
        for r in sqlx::query(
            "SELECT problem_id, design, updated_at FROM problem_drafts ORDER BY problem_id",
        )
        .fetch_all(p)
        .await?
        {
            d.drafts.push(DraftRec {
                problem_id: r.try_get("problem_id")?,
                design: r.try_get("design")?,
                updated_at: r.try_get("updated_at")?,
            });
        }
        for r in
            sqlx::query("SELECT problem_id, tier, at FROM hint_unlocks ORDER BY problem_id, tier")
                .fetch_all(p)
                .await?
        {
            d.hints.push(HintRec {
                problem_id: r.try_get("problem_id")?,
                tier: r.try_get("tier")?,
                at: r.try_get("at")?,
            });
        }
        for r in sqlx::query("SELECT problem_id, at FROM runs ORDER BY at, problem_id")
            .fetch_all(p)
            .await?
        {
            d.runs.push(RunRec {
                problem_id: r.try_get("problem_id")?,
                at: r.try_get("at")?,
            });
        }
        d.activity_days = sqlx::query_scalar("SELECT day FROM activity_days ORDER BY day")
            .fetch_all(p)
            .await?;
        for r in sqlx::query("SELECT kind, id, at FROM reads ORDER BY kind, id")
            .fetch_all(p)
            .await?
        {
            d.reads.push(ReadRec {
                kind: r.try_get("kind")?,
                id: r.try_get("id")?,
                at: r.try_get("at")?,
            });
        }
        for r in sqlx::query(
            "SELECT problem_id, drill_id, answer, ok, at FROM estimates ORDER BY at, problem_id, drill_id",
        )
        .fetch_all(p)
        .await?
        {
            d.estimates.push(EstimateRec {
                problem_id: r.try_get("problem_id")?,
                drill_id: r.try_get("drill_id")?,
                answer: r.try_get("answer")?,
                ok: r.try_get::<i64, _>("ok")? == 1,
                at: r.try_get("at")?,
            });
        }
        for r in sqlx::query(
            "SELECT question_id, correct, day, at FROM quiz_attempts ORDER BY at, question_id",
        )
        .fetch_all(p)
        .await?
        {
            d.quiz_attempts.push(QuizRec {
                question_id: r.try_get("question_id")?,
                correct: r.try_get::<i64, _>("correct")? == 1,
                day: r.try_get("day")?,
                at: r.try_get("at")?,
            });
        }
        for r in sqlx::query(
            "SELECT question_id, step, lapses, due_on, last_on FROM review_cards ORDER BY question_id",
        )
        .fetch_all(p)
        .await?
        {
            d.review_cards.push(ReviewCardRec {
                question_id: r.try_get("question_id")?,
                step: r.try_get("step")?,
                lapses: r.try_get("lapses")?,
                due_on: r.try_get("due_on")?,
                last_on: r.try_get("last_on")?,
            });
        }
        for r in sqlx::query(
            "SELECT problem_id, best_cost, solved_at, attempts FROM challenge_results ORDER BY problem_id",
        )
        .fetch_all(p)
        .await?
        {
            d.challenges.push(ChallengeRec {
                problem_id: r.try_get("problem_id")?,
                best_cost: r.try_get("best_cost")?,
                solved_at: r.try_get("solved_at")?,
                attempts: r.try_get("attempts")?,
            });
        }
        for r in sqlx::query(
            "SELECT id, cache_key, feature, provider, model, prompt_version, problem_id, design_hash, run_ref, lang, output,
                    input_tokens, output_tokens, created_at FROM ai_responses ORDER BY created_at, id",
        )
        .fetch_all(p)
        .await?
        {
            let id: i64 = r.try_get("id")?;
            let mut threads: Vec<AiThreadRec> = Vec::new();
            for t in sqlx::query(
                "SELECT h.question, t.role, t.text, t.created_at FROM ai_thread_turns t JOIN ai_threads h ON h.id = t.thread_id
                 WHERE h.response_id = ? ORDER BY h.question, t.n",
            )
            .bind(id)
            .fetch_all(p)
            .await?
            {
                let q: i64 = t.try_get("question")?;
                let turn = AiTurnRec { role: t.try_get("role")?, text: t.try_get("text")?, created_at: t.try_get("created_at")?, phase: None, highlight: None };
                match threads.last_mut() {
                    Some(th) if th.question == q => th.turns.push(turn),
                    _ => threads.push(AiThreadRec { question: q, turns: vec![turn] }),
                }
            }
            d.ai_responses.push(AiResponseRec {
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
                threads,
            });
        }
        for r in sqlx::query(
            "SELECT id, problem_id, provider, model, lang, started_at, ended_at, paused_ms, pauses, phase, debrief,
                    input_tokens, output_tokens FROM ai_interviews ORDER BY started_at, id",
        )
        .fetch_all(p)
        .await?
        {
            let id: i64 = r.try_get("id")?;
            let mut turns = Vec::new();
            for t in sqlx::query("SELECT role, phase, text, highlight, created_at FROM ai_interview_turns WHERE interview_id = ? ORDER BY n")
                .bind(id)
                .fetch_all(p)
                .await?
            {
                turns.push(AiTurnRec {
                    role: t.try_get("role")?,
                    text: t.try_get("text")?,
                    created_at: t.try_get("created_at")?,
                    phase: Some(t.try_get("phase")?),
                    highlight: Some(t.try_get("highlight")?),
                });
            }
            d.ai_interviews.push(AiInterviewRec {
                problem_id: r.try_get("problem_id")?,
                provider: r.try_get("provider")?,
                model: r.try_get("model")?,
                lang: r.try_get("lang")?,
                started_at: r.try_get("started_at")?,
                ended_at: r.try_get("ended_at")?,
                paused_ms: r.try_get("paused_ms")?,
                pauses: r.try_get("pauses")?,
                phase: r.try_get("phase")?,
                debrief: r.try_get("debrief")?,
                input_tokens: r.try_get("input_tokens")?,
                output_tokens: r.try_get("output_tokens")?,
                turns,
            });
        }
        for r in sqlx::query(&format!("{LEARNING} ORDER BY kind, id"))
            .fetch_all(p)
            .await?
        {
            d.learning.push(mark_row(&r)?);
        }
        for r in sqlx::query(&format!("{ANSWERS} ORDER BY problem_id, design, question"))
            .fetch_all(p)
            .await?
        {
            d.review_answers.push(answer_row(&r)?);
        }
        for r in sqlx::query(STRICT).fetch_all(p).await? {
            d.strict.push(strict_row(&r)?);
        }
        Ok(d)
    }

    /// How many records in `d` already exist here (by their key).
    pub async fn import_conflicts(&self, d: &ExportData) -> Result<u64> {
        let p = &self.pool;
        let mut n = 0u64;
        let count = |sql: &'static str| sqlx::query_scalar::<_, i64>(sql);
        for s in &d.settings {
            n += (count("SELECT count(*) FROM settings WHERE key = ?")
                .bind(&s.key)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        for s in &d.statuses {
            n += (count("SELECT count(*) FROM problem_status WHERE problem_id = ?")
                .bind(&s.problem_id)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        for s in &d.drafts {
            n += (count("SELECT count(*) FROM problem_drafts WHERE problem_id = ?")
                .bind(&s.problem_id)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        for s in &d.review_cards {
            n += (count("SELECT count(*) FROM review_cards WHERE question_id = ?")
                .bind(&s.question_id)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        for s in &d.challenges {
            n += (count("SELECT count(*) FROM challenge_results WHERE problem_id = ?")
                .bind(&s.problem_id)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        for s in &d.ai_responses {
            n += (count("SELECT count(*) FROM ai_responses WHERE cache_key = ?")
                .bind(&s.cache_key)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        for s in &d.ai_interviews {
            n += (count(
                "SELECT count(*) FROM ai_interviews WHERE started_at = ? AND problem_id = ?",
            )
            .bind(s.started_at)
            .bind(&s.problem_id)
            .fetch_one(p)
            .await?
                > 0) as u64;
        }
        for s in &d.learning {
            n += (count("SELECT count(*) FROM learning WHERE kind = ? AND id = ?")
                .bind(s.kind.id())
                .bind(&s.id)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        for s in &d.review_answers {
            n += (count(
                "SELECT count(*) FROM review_answers WHERE problem_id = ? AND design = ? AND question = ?",
            )
            .bind(&s.problem_id)
            .bind(&s.design)
            .bind(&s.question)
            .fetch_one(p)
            .await?
                > 0) as u64;
        }
        for s in &d.strict {
            n += (count("SELECT count(*) FROM strict_results WHERE problem_id = ?")
                .bind(&s.problem_id)
                .fetch_one(p)
                .await?
                > 0) as u64;
        }
        Ok(n)
    }

    /// Merge `d` in one transaction. Keyed records keep the newer one; progress never goes
    /// back (a solved problem stays solved, the best score and cost only improve); history
    /// (submissions, runs, attempts) is added once, matched by its time.
    pub async fn import_merge(&self, d: &ExportData) -> Result<BTreeMap<&'static str, MergeStats>> {
        let mut tx = self.pool.begin().await?;
        let mut out: BTreeMap<&'static str, MergeStats> = BTreeMap::new();

        let st = out.entry("settings").or_default();
        for s in &d.settings {
            let have: Option<i64> =
                sqlx::query_scalar("SELECT updated_at FROM settings WHERE key = ?")
                    .bind(&s.key)
                    .fetch_optional(&mut *tx)
                    .await?;
            match have {
                Some(t) if t >= s.updated_at => st.unchanged += 1,
                h => {
                    sqlx::query(
                        "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
                         ON CONFLICT (key) DO UPDATE SET value = excluded.value,
                                                         updated_at = excluded.updated_at",
                    )
                    .bind(&s.key)
                    .bind(serde_json::to_string(&s.value)?)
                    .bind(s.updated_at)
                    .execute(&mut *tx)
                    .await?;
                    if h.is_some() {
                        st.updated += 1
                    } else {
                        st.added += 1
                    }
                }
            }
        }

        let st = out.entry("submissions").or_default();
        for s in &d.submissions {
            let have: i64 = sqlx::query_scalar(
                "SELECT count(*) FROM submissions WHERE problem_id = ? AND created_at = ?",
            )
            .bind(&s.problem_id)
            .bind(s.created_at)
            .fetch_one(&mut *tx)
            .await?;
            if have > 0 {
                st.unchanged += 1;
                continue;
            }
            sqlx::query(
                // N1: the run summary columns come from the judgement, as migration 0008 did, so
                // the export format (v1) doesn't change.
                "INSERT INTO submissions (problem_id, created_at, design, verdict, score, correctness,
                 cost_score, latency_score, cost_usd, p95_ms, results, p99_ms, error_rate)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11,
                   CASE WHEN json_valid(?11) THEN json_extract(?11, '$.tests[0].p99_ms') END,
                   CASE WHEN json_valid(?11) THEN json_extract(?11, '$.tests[0].error_rate') END)",
            )
            .bind(&s.problem_id)
            .bind(s.created_at)
            .bind(&s.design)
            .bind(&s.verdict)
            .bind(s.score)
            .bind(s.correctness)
            .bind(s.cost_score)
            .bind(s.latency_score)
            .bind(s.cost_usd)
            .bind(s.p95_ms)
            .bind(&s.results)
            .execute(&mut *tx)
            .await?;
            st.added += 1;
        }

        let st = out.entry("statuses").or_default();
        for s in &d.statuses {
            let have = sqlx::query(
                "SELECT status, best_score, first_solved_at, updated_at FROM problem_status
                 WHERE problem_id = ?",
            )
            .bind(&s.problem_id)
            .fetch_optional(&mut *tx)
            .await?;
            let (status, best, first, updated, existed) = match &have {
                Some(r) => {
                    let mine: String = r.try_get("status")?;
                    let my_best: i64 = r.try_get("best_score")?;
                    let my_first: Option<i64> = r.try_get("first_solved_at")?;
                    let my_upd: i64 = r.try_get("updated_at")?;
                    let solved = mine == "solved" || s.status == "solved";
                    let first = match (my_first, s.first_solved_at) {
                        (Some(a), Some(b)) => Some(a.min(b)),
                        (a, b) => a.or(b),
                    };
                    let next = (
                        if solved { "solved" } else { "attempted" }.to_string(),
                        my_best.max(s.best_score),
                        first,
                        my_upd.max(s.updated_at),
                        true,
                    );
                    if next.0 == mine && next.1 == my_best && next.2 == my_first && next.3 == my_upd
                    {
                        st.unchanged += 1;
                        continue;
                    }
                    next
                }
                None => (
                    s.status.clone(),
                    s.best_score,
                    s.first_solved_at,
                    s.updated_at,
                    false,
                ),
            };
            // The best submission here, if any (ids are local; the file carries none).
            let best_id: Option<i64> = sqlx::query_scalar(
                "SELECT id FROM submissions WHERE problem_id = ? ORDER BY score DESC, created_at LIMIT 1",
            )
            .bind(&s.problem_id)
            .fetch_optional(&mut *tx)
            .await?;
            sqlx::query(
                "INSERT INTO problem_status (problem_id, status, best_score, best_submission_id,
                 first_solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
                 ON CONFLICT (problem_id) DO UPDATE SET status = excluded.status,
                   best_score = excluded.best_score, best_submission_id = excluded.best_submission_id,
                   first_solved_at = excluded.first_solved_at, updated_at = excluded.updated_at",
            )
            .bind(&s.problem_id)
            .bind(&status)
            .bind(best)
            .bind(best_id)
            .bind(first)
            .bind(updated)
            .execute(&mut *tx)
            .await?;
            if existed {
                st.updated += 1
            } else {
                st.added += 1
            }
        }

        let st = out.entry("drafts").or_default();
        for s in &d.drafts {
            let have: Option<i64> =
                sqlx::query_scalar("SELECT updated_at FROM problem_drafts WHERE problem_id = ?")
                    .bind(&s.problem_id)
                    .fetch_optional(&mut *tx)
                    .await?;
            match have {
                Some(t) if t >= s.updated_at => st.unchanged += 1,
                h => {
                    sqlx::query(
                        "INSERT INTO problem_drafts (problem_id, design, updated_at) VALUES (?, ?, ?)
                         ON CONFLICT (problem_id) DO UPDATE SET design = excluded.design,
                                                                updated_at = excluded.updated_at",
                    )
                    .bind(&s.problem_id)
                    .bind(&s.design)
                    .bind(s.updated_at)
                    .execute(&mut *tx)
                    .await?;
                    if h.is_some() {
                        st.updated += 1
                    } else {
                        st.added += 1
                    }
                }
            }
        }

        let st = out.entry("hints").or_default();
        for s in &d.hints {
            let r = sqlx::query(
                "INSERT OR IGNORE INTO hint_unlocks (problem_id, tier, at) VALUES (?, ?, ?)",
            )
            .bind(&s.problem_id)
            .bind(s.tier)
            .bind(s.at)
            .execute(&mut *tx)
            .await?;
            if r.rows_affected() > 0 {
                st.added += 1
            } else {
                st.unchanged += 1
            }
        }

        let st = out.entry("runs").or_default();
        for s in &d.runs {
            let have: i64 =
                sqlx::query_scalar("SELECT count(*) FROM runs WHERE problem_id = ? AND at = ?")
                    .bind(&s.problem_id)
                    .bind(s.at)
                    .fetch_one(&mut *tx)
                    .await?;
            if have > 0 {
                st.unchanged += 1;
                continue;
            }
            sqlx::query("INSERT INTO runs (problem_id, at) VALUES (?, ?)")
                .bind(&s.problem_id)
                .bind(s.at)
                .execute(&mut *tx)
                .await?;
            st.added += 1;
        }

        let st = out.entry("activity_days").or_default();
        for day in &d.activity_days {
            let r = sqlx::query("INSERT OR IGNORE INTO activity_days (day) VALUES (?)")
                .bind(day)
                .execute(&mut *tx)
                .await?;
            if r.rows_affected() > 0 {
                st.added += 1
            } else {
                st.unchanged += 1
            }
        }

        let st = out.entry("reads").or_default();
        for s in &d.reads {
            let have: Option<i64> =
                sqlx::query_scalar("SELECT at FROM reads WHERE kind = ? AND id = ?")
                    .bind(&s.kind)
                    .bind(&s.id)
                    .fetch_optional(&mut *tx)
                    .await?;
            match have {
                Some(t) if t >= s.at => st.unchanged += 1,
                h => {
                    sqlx::query(
                        "INSERT INTO reads (kind, id, at) VALUES (?, ?, ?)
                         ON CONFLICT (kind, id) DO UPDATE SET at = excluded.at",
                    )
                    .bind(&s.kind)
                    .bind(&s.id)
                    .bind(s.at)
                    .execute(&mut *tx)
                    .await?;
                    if h.is_some() {
                        st.updated += 1
                    } else {
                        st.added += 1
                    }
                }
            }
        }

        let st = out.entry("estimates").or_default();
        for s in &d.estimates {
            let have: i64 = sqlx::query_scalar(
                "SELECT count(*) FROM estimates WHERE problem_id = ? AND drill_id = ? AND at = ?",
            )
            .bind(&s.problem_id)
            .bind(&s.drill_id)
            .bind(s.at)
            .fetch_one(&mut *tx)
            .await?;
            if have > 0 {
                st.unchanged += 1;
                continue;
            }
            sqlx::query("INSERT INTO estimates (problem_id, drill_id, answer, ok, at) VALUES (?, ?, ?, ?, ?)")
                .bind(&s.problem_id)
                .bind(&s.drill_id)
                .bind(s.answer)
                .bind(i64::from(s.ok))
                .bind(s.at)
                .execute(&mut *tx)
                .await?;
            st.added += 1;
        }

        let st = out.entry("quiz_attempts").or_default();
        for s in &d.quiz_attempts {
            let have: i64 = sqlx::query_scalar(
                "SELECT count(*) FROM quiz_attempts WHERE question_id = ? AND at = ?",
            )
            .bind(&s.question_id)
            .bind(s.at)
            .fetch_one(&mut *tx)
            .await?;
            if have > 0 {
                st.unchanged += 1;
                continue;
            }
            sqlx::query(
                "INSERT INTO quiz_attempts (question_id, correct, day, at) VALUES (?, ?, ?, ?)",
            )
            .bind(&s.question_id)
            .bind(i64::from(s.correct))
            .bind(&s.day)
            .bind(s.at)
            .execute(&mut *tx)
            .await?;
            st.added += 1;
        }

        let st = out.entry("review_cards").or_default();
        for s in &d.review_cards {
            let have: Option<String> =
                sqlx::query_scalar("SELECT last_on FROM review_cards WHERE question_id = ?")
                    .bind(&s.question_id)
                    .fetch_optional(&mut *tx)
                    .await?;
            // Dates are YYYY-MM-DD, so text order is date order.
            match have {
                Some(t) if t >= s.last_on => st.unchanged += 1,
                h => {
                    sqlx::query(
                        "INSERT INTO review_cards (question_id, step, lapses, due_on, last_on)
                         VALUES (?, ?, ?, ?, ?)
                         ON CONFLICT (question_id) DO UPDATE SET step = excluded.step,
                           lapses = excluded.lapses, due_on = excluded.due_on, last_on = excluded.last_on",
                    )
                    .bind(&s.question_id)
                    .bind(s.step)
                    .bind(s.lapses)
                    .bind(&s.due_on)
                    .bind(&s.last_on)
                    .execute(&mut *tx)
                    .await?;
                    if h.is_some() {
                        st.updated += 1
                    } else {
                        st.added += 1
                    }
                }
            }
        }

        let st = out.entry("challenges").or_default();
        for s in &d.challenges {
            let have = sqlx::query(
                "SELECT best_cost, solved_at, attempts FROM challenge_results WHERE problem_id = ?",
            )
            .bind(&s.problem_id)
            .fetch_optional(&mut *tx)
            .await?;
            let merged = match &have {
                Some(r) => {
                    let cost: Option<f64> = r.try_get("best_cost")?;
                    let at: Option<i64> = r.try_get("solved_at")?;
                    let n: i64 = r.try_get("attempts")?;
                    let next = (
                        match (cost, s.best_cost) {
                            (Some(a), Some(b)) => Some(a.min(b)),
                            (a, b) => a.or(b),
                        },
                        match (at, s.solved_at) {
                            (Some(a), Some(b)) => Some(a.min(b)),
                            (a, b) => a.or(b),
                        },
                        n.max(s.attempts),
                    );
                    if next == (cost, at, n) {
                        st.unchanged += 1;
                        continue;
                    }
                    next
                }
                None => (s.best_cost, s.solved_at, s.attempts),
            };
            sqlx::query(
                "INSERT INTO challenge_results (problem_id, best_cost, solved_at, attempts)
                 VALUES (?, ?, ?, ?)
                 ON CONFLICT (problem_id) DO UPDATE SET best_cost = excluded.best_cost,
                   solved_at = excluded.solved_at, attempts = excluded.attempts",
            )
            .bind(&s.problem_id)
            .bind(merged.0)
            .bind(merged.1)
            .bind(merged.2)
            .execute(&mut *tx)
            .await?;
            if have.is_some() {
                st.updated += 1
            } else {
                st.added += 1
            }
        }

        // AI history (export v2): added once, matched by its key; this machine's copy wins.
        let st = out.entry("ai_responses").or_default();
        for s in &d.ai_responses {
            let have: Option<i64> =
                sqlx::query_scalar("SELECT id FROM ai_responses WHERE cache_key = ?")
                    .bind(&s.cache_key)
                    .fetch_optional(&mut *tx)
                    .await?;
            if have.is_some() {
                st.unchanged += 1;
                continue;
            }
            let id = sqlx::query(
                "INSERT INTO ai_responses (cache_key, feature, provider, model, prompt_version, problem_id, design_hash, run_ref, lang, output, input_tokens, output_tokens, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&s.cache_key)
            .bind(&s.feature)
            .bind(&s.provider)
            .bind(&s.model)
            .bind(s.prompt_version)
            .bind(&s.problem_id)
            .bind(&s.design_hash)
            .bind(&s.run_ref)
            .bind(&s.lang)
            .bind(&s.output)
            .bind(s.input_tokens)
            .bind(s.output_tokens)
            .bind(s.created_at)
            .execute(&mut *tx)
            .await?
            .last_insert_rowid();
            for th in &s.threads {
                let created = th
                    .turns
                    .first()
                    .map(|t| t.created_at)
                    .unwrap_or(s.created_at);
                let tid = sqlx::query(
                    "INSERT INTO ai_threads (response_id, question, created_at) VALUES (?, ?, ?)",
                )
                .bind(id)
                .bind(th.question)
                .bind(created)
                .execute(&mut *tx)
                .await?
                .last_insert_rowid();
                for (i, t) in th.turns.iter().enumerate() {
                    sqlx::query("INSERT INTO ai_thread_turns (thread_id, n, role, text, created_at) VALUES (?, ?, ?, ?, ?)")
                        .bind(tid)
                        .bind(i as i64 + 1)
                        .bind(&t.role)
                        .bind(&t.text)
                        .bind(t.created_at)
                        .execute(&mut *tx)
                        .await?;
                }
            }
            st.added += 1;
        }
        let st = out.entry("ai_interviews").or_default();
        for s in &d.ai_interviews {
            let have: Option<i64> = sqlx::query_scalar(
                "SELECT id FROM ai_interviews WHERE started_at = ? AND problem_id = ?",
            )
            .bind(s.started_at)
            .bind(&s.problem_id)
            .fetch_optional(&mut *tx)
            .await?;
            if have.is_some() {
                st.unchanged += 1;
                continue;
            }
            let id = sqlx::query(
                "INSERT INTO ai_interviews (problem_id, provider, model, lang, started_at, ended_at, paused_ms, pauses, phase, submission_id, debrief, input_tokens, output_tokens)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)",
            )
            .bind(&s.problem_id)
            .bind(&s.provider)
            .bind(&s.model)
            .bind(&s.lang)
            .bind(s.started_at)
            .bind(s.ended_at)
            .bind(s.paused_ms)
            .bind(&s.pauses)
            .bind(&s.phase)
            .bind(&s.debrief)
            .bind(s.input_tokens)
            .bind(s.output_tokens)
            .execute(&mut *tx)
            .await?
            .last_insert_rowid();
            for (i, t) in s.turns.iter().enumerate() {
                sqlx::query(
                    "INSERT INTO ai_interview_turns (interview_id, n, role, phase, text, highlight, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                )
                .bind(id)
                .bind(i as i64 + 1)
                .bind(&t.role)
                .bind(t.phase.as_deref().unwrap_or(&s.phase))
                .bind(&t.text)
                .bind(t.highlight.as_deref().unwrap_or("[]"))
                .bind(t.created_at)
                .execute(&mut *tx)
                .await?;
            }
            st.added += 1;
        }

        let st = out.entry("learning").or_default();
        for s in &d.learning {
            let one = || {
                sqlx::query("SELECT kind, id, step, reached, done_at, best, updated_at FROM learning WHERE kind = ? AND id = ?")
                    .bind(s.kind.id())
                    .bind(&s.id)
            };
            let have = one().fetch_optional(&mut *tx).await?;
            let before = have.as_ref().map(mark_row).transpose()?;
            sqlx::query(PUT_MARK)
                .bind(s.kind.id())
                .bind(&s.id)
                .bind(s.step)
                .bind(s.reached)
                .bind(s.done_at)
                .bind(s.best)
                .bind(s.updated_at)
                .execute(&mut *tx)
                .await?;
            let after = mark_row(&one().fetch_one(&mut *tx).await?)?;
            match before {
                None => st.added += 1,
                Some(b) if b == after => st.unchanged += 1,
                Some(_) => st.updated += 1,
            }
        }

        // Strict mode: passed once stays passed, the earlier time and the larger count win.
        let st = out.entry("strict").or_default();
        for s in &d.strict {
            let have = sqlx::query(
                "SELECT problem_id, passed_at, attempts FROM strict_results WHERE problem_id = ?",
            )
            .bind(&s.problem_id)
            .fetch_optional(&mut *tx)
            .await?
            .map(|r| strict_row(&r))
            .transpose()?;
            let next = match &have {
                None => s.clone(),
                Some(h) => StrictRec {
                    problem_id: h.problem_id.clone(),
                    passed_at: match (h.passed_at, s.passed_at) {
                        (Some(a), Some(b)) => Some(a.min(b)),
                        (a, b) => a.or(b),
                    },
                    attempts: h.attempts.max(s.attempts),
                },
            };
            match &have {
                Some(h) if *h == next => {
                    st.unchanged += 1;
                    continue;
                }
                Some(_) => st.updated += 1,
                None => st.added += 1,
            }
            sqlx::query(
                "INSERT INTO strict_results (problem_id, passed_at, attempts) VALUES (?, ?, ?)
                 ON CONFLICT (problem_id) DO UPDATE SET passed_at = excluded.passed_at,
                   attempts = excluded.attempts",
            )
            .bind(&next.problem_id)
            .bind(next.passed_at)
            .bind(next.attempts)
            .execute(&mut *tx)
            .await?;
        }

        let st = out.entry("review_answers").or_default();
        for s in &d.review_answers {
            let one = || {
                sqlx::query("SELECT problem_id, design, question, answer, updated_at FROM review_answers WHERE problem_id = ? AND design = ? AND question = ?")
                    .bind(&s.problem_id)
                    .bind(&s.design)
                    .bind(&s.question)
            };
            let have = one().fetch_optional(&mut *tx).await?;
            let before = have.as_ref().map(answer_row).transpose()?;
            sqlx::query(PUT_ANSWER)
                .bind(&s.problem_id)
                .bind(&s.design)
                .bind(&s.question)
                .bind(s.answer.id())
                .bind(s.updated_at)
                .execute(&mut *tx)
                .await?;
            let after = answer_row(&one().fetch_one(&mut *tx).await?)?;
            match before {
                None => st.added += 1,
                Some(b) if b == after => st.unchanged += 1,
                Some(_) => st.updated += 1,
            }
        }

        tx.commit().await?;
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::progress::NewSubmission;
    use crate::testutil::temp_dir;

    fn sub(problem: &str, score: i64, solved: bool, day: &str) -> NewSubmission {
        NewSubmission {
            problem_id: problem.into(),
            design: "{}".into(),
            verdict: if solved { "accepted" } else { "slo_breach" }.into(),
            score,
            correctness: score,
            cost_score: 0,
            latency_score: 0,
            cost_usd: 100.0,
            p95_ms: 20.0,
            p99_ms: 35.0,
            error_rate: 0.0,
            results: "{}".into(),
            solved,
            local_day: day.into(),
        }
    }

    #[tokio::test]
    async fn export_then_merge_into_another_db_is_lossless_and_idempotent() {
        let a = UserDb::open(&temp_dir("xfer-a").join("user.db"))
            .await
            .unwrap();
        let b = UserDb::open(&temp_dir("xfer-b").join("user.db"))
            .await
            .unwrap();
        a.record_submission(&sub("url", 90, true, "2026-11-20"))
            .await
            .unwrap();
        a.set_setting("theme", &serde_json::json!("ink"))
            .await
            .unwrap();
        a.set_setting("window.bounds", &serde_json::json!(1))
            .await
            .unwrap();
        a.set_read("sample", "hello", true).await.unwrap();
        a.unlock_hint("url", 1).await.unwrap();

        let d = a.export_all(|k| k != "window.bounds").await.unwrap();
        assert_eq!(
            d.settings
                .iter()
                .map(|s| s.key.as_str())
                .collect::<Vec<_>>(),
            ["theme"]
        );
        assert_eq!(d.submissions.len(), 1);
        assert_eq!(d.activity_days, ["2026-11-20"]);

        // B attempted the same problem earlier with a lower score.
        b.record_submission(&sub("url", 40, false, "2026-11-19"))
            .await
            .unwrap();
        assert_eq!(b.import_conflicts(&d).await.unwrap(), 1);
        let stats = b.import_merge(&d).await.unwrap();
        assert_eq!(stats["submissions"].added, 1);
        assert_eq!(stats["statuses"].updated, 1);
        let s = &b.problem_statuses().await.unwrap()[0];
        assert_eq!((s.status.as_str(), s.best_score), ("solved", 90));
        // The best submission points at B's own copy of the 90.
        let best = b
            .submission(s.best_submission_id.unwrap())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(best.summary.score, 90);
        assert_eq!(b.reads("sample").await.unwrap(), ["hello"]);
        assert_eq!(b.hints_unlocked("url").await.unwrap(), 1);
        assert_eq!(b.streak("2026-11-20").await.unwrap(), 2);

        // Importing again changes nothing.
        let again = b.import_merge(&d).await.unwrap();
        assert!(
            again.values().all(|m| m.added == 0 && m.updated == 0),
            "{again:?}"
        );
        assert_eq!(b.submissions("url").await.unwrap().len(), 2);
    }

    #[tokio::test]
    async fn ai_history_travels_once_and_usage_stays_behind() {
        let a = UserDb::open(&temp_dir("xfer-ai-a").join("user.db"))
            .await
            .unwrap();
        let b = UserDb::open(&temp_dir("xfer-ai-b").join("user.db"))
            .await
            .unwrap();
        let id = a
            .put_ai_response(&crate::ai::NewAiResponse {
                cache_key: "k1",
                feature: "review",
                provider: "anthropic",
                model: "claude-sonnet-5-5",
                prompt_version: 1,
                problem_id: Some("url"),
                design_hash: "h",
                run_ref: None,
                lang: "pt-BR",
                output: "{\"summary\":\"Ótimo\"}",
                input_tokens: 10,
                output_tokens: 4,
            })
            .await
            .unwrap();
        a.push_ai_thread_turns(id, 2, &[("user", "Por quê?"), ("ai", "{\"answer\":\"x\"}")])
            .await
            .unwrap();
        let iv = a
            .create_ai_interview("pastebin", "anthropic", "m", "en", "requirements")
            .await
            .unwrap();
        a.push_ai_interview_turn(
            iv,
            "ai",
            "requirements",
            "{\"say\":\"Hi\"}",
            "[]",
            None,
            Some("{}"),
        )
        .await
        .unwrap();
        a.add_ai_usage("anthropic", "m", 99, 9).await.unwrap();

        let d = a.export_all(|_| false).await.unwrap();
        assert_eq!(d.ai_responses.len(), 1);
        assert_eq!(d.ai_responses[0].threads[0].question, 2);
        assert_eq!(d.ai_responses[0].threads[0].turns.len(), 2);
        assert_eq!(
            d.ai_interviews[0].turns[0].phase.as_deref(),
            Some("requirements")
        );
        // Through JSON, as a file would go.
        let d: ExportData = serde_json::from_str(&serde_json::to_string(&d).unwrap()).unwrap();
        let stats = b.import_merge(&d).await.unwrap();
        assert_eq!(stats["ai_responses"].added, 1);
        assert_eq!(stats["ai_interviews"].added, 1);
        assert_eq!(b.import_conflicts(&d).await.unwrap(), 2);
        let again = b.import_merge(&d).await.unwrap();
        assert_eq!(
            (
                again["ai_responses"].unchanged,
                again["ai_interviews"].unchanged
            ),
            (1, 1)
        );
        let got = b.ai_response_by_key("k1").await.unwrap().unwrap();
        assert_eq!(
            b.ai_thread_turns(got.id, 2).await.unwrap()[0].text,
            "Por quê?"
        );
        assert!(
            b.ai_usage().await.unwrap().is_empty(),
            "the token counter is per machine"
        );
        assert_eq!(b.ai_interviews().await.unwrap()[0].submission_id, None);
    }

    #[test]
    fn a_v1_export_without_ai_sections_still_reads() {
        let d: ExportData = serde_json::from_str("{\"settings\":[],\"challenges\":[]}").unwrap();
        assert!(d.ai_responses.is_empty() && d.ai_interviews.is_empty());
    }

    #[tokio::test]
    async fn lessons_travel_and_a_merge_keeps_the_best_of_both() {
        use crate::learning::LearnKind::{Lesson, Task};
        let a = UserDb::open(&temp_dir("xfer-learn-a").join("user.db"))
            .await
            .unwrap();
        let b = UserDb::open(&temp_dir("xfer-learn-b").join("user.db"))
            .await
            .unwrap();
        a.mark_learning(Lesson, "caching", 7, true, Some(1))
            .await
            .unwrap();
        a.mark_learning(Task, "two-leeks", 0, true, None)
            .await
            .unwrap();
        b.mark_learning(Lesson, "caching", 2, false, Some(2))
            .await
            .unwrap();
        let d = a.export_all(|_| false).await.unwrap();
        let d: ExportData = serde_json::from_str(&serde_json::to_string(&d).unwrap()).unwrap();
        assert_eq!(b.import_conflicts(&d).await.unwrap(), 1);
        let st = b.import_merge(&d).await.unwrap()["learning"];
        assert_eq!((st.added, st.updated), (1, 1));
        let m = b.learning().await.unwrap();
        let c = m.iter().find(|m| m.id == "caching").unwrap();
        assert!(c.done_at.is_some());
        assert_eq!((c.reached, c.best), (7, Some(2)));
        assert_eq!(
            b.import_merge(&d).await.unwrap()["learning"].unchanged,
            2,
            "again: nothing new"
        );
    }

    #[tokio::test]
    async fn a_strict_pass_travels_and_never_goes_back() {
        let a = UserDb::open(&temp_dir("xfer-strict-a").join("user.db"))
            .await
            .unwrap();
        let b = UserDb::open(&temp_dir("xfer-strict-b").join("user.db"))
            .await
            .unwrap();
        a.record_strict("url", true).await.unwrap();
        a.record_strict("chat", false).await.unwrap();
        b.record_strict("url", false).await.unwrap();
        b.record_strict("url", false).await.unwrap();
        let d = a.export_all(|_| false).await.unwrap();
        assert_eq!(b.import_conflicts(&d).await.unwrap(), 1);
        let st = b.import_merge(&d).await.unwrap()["strict"];
        assert_eq!((st.added, st.updated, st.unchanged), (1, 1, 0));
        let url = b.strict_results().await.unwrap().remove(1);
        assert!(url.passed_at.is_some());
        assert_eq!(url.attempts, 2);
        // The machine that never passed brings nothing back.
        let d = ExportData {
            strict: vec![StrictRec {
                problem_id: "url".into(),
                passed_at: None,
                attempts: 1,
            }],
            ..Default::default()
        };
        assert_eq!(b.import_merge(&d).await.unwrap()["strict"].unchanged, 1);
    }

    #[tokio::test]
    async fn answers_travel_and_the_newer_one_stays() {
        use crate::ReviewAnswer::{Add, Hosting, Risk};
        let a = UserDb::open(&temp_dir("xfer-ans-a").join("user.db"))
            .await
            .unwrap();
        let b = UserDb::open(&temp_dir("xfer-ans-b").join("user.db"))
            .await
            .unwrap();
        a.set_review_answer("url", "d1", "off:lb", Some(Risk))
            .await
            .unwrap();
        a.set_review_answer("url", "d2", "off:lb", Some(Add))
            .await
            .unwrap();
        let mut d = a.export_all(|_| false).await.unwrap();
        b.set_review_answer("url", "d1", "off:lb", Some(Hosting))
            .await
            .unwrap();
        d.review_answers[0].updated_at = 5; // long before b's own
        assert_eq!(b.import_conflicts(&d).await.unwrap(), 1);
        let st = b.import_merge(&d).await.unwrap()["review_answers"];
        assert_eq!((st.added, st.updated, st.unchanged), (1, 0, 1));
        let kept = b.review_answers("url", "d1").await.unwrap();
        assert_eq!(kept[0].answer, Hosting);
    }

    #[tokio::test]
    async fn merge_never_downgrades() {
        let a = UserDb::open(&temp_dir("xfer-c").join("user.db"))
            .await
            .unwrap();
        a.record_submission(&sub("url", 95, true, "2026-11-20"))
            .await
            .unwrap();
        let mut d = ExportData::default();
        d.statuses.push(StatusRec {
            problem_id: "url".into(),
            status: "attempted".into(),
            best_score: 10,
            first_solved_at: None,
            updated_at: i64::MAX / 2,
        });
        d.settings.push(SettingRec {
            key: "theme".into(),
            value: serde_json::json!("paper"),
            updated_at: 1,
        });
        a.set_setting("theme", &serde_json::json!("ink"))
            .await
            .unwrap();
        a.import_merge(&d).await.unwrap();
        let s = &a.problem_statuses().await.unwrap()[0];
        assert_eq!((s.status.as_str(), s.best_score), ("solved", 95));
        assert!(s.first_solved_at.is_some());
        // The older setting from the file loses.
        assert_eq!(
            a.get_setting("theme").await.unwrap(),
            Some(serde_json::json!("ink"))
        );
    }
}
