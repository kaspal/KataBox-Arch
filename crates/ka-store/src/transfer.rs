//! Progress export and import (U3, ADR 0015): every user.db record that is about the user's
//! practice, as plain data, and a merge that keeps the newer record and never loses progress.
//! Recent files and installed packs stay on this machine (paths and files that don't travel).
//! Which settings travel is the caller's choice (`ka-app` allow-lists them).

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::Result;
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
