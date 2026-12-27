//! Strict mode in `user.db` (migration 0015, ADR 0041): per problem, when a design first
//! survived the loss of every part, and the tries.

use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::user::UserDb;
use crate::{Result, now_ms};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StrictRec {
    pub problem_id: String,
    pub passed_at: Option<i64>,
    pub attempts: i64,
}

pub(crate) const STRICT: &str =
    "SELECT problem_id, passed_at, attempts FROM strict_results ORDER BY problem_id";

pub(crate) fn strict_row(r: &sqlx::sqlite::SqliteRow) -> Result<StrictRec> {
    Ok(StrictRec {
        problem_id: r.try_get("problem_id")?,
        passed_at: r.try_get("passed_at")?,
        attempts: r.try_get("attempts")?,
    })
}

impl UserDb {
    /// One try. The first pass stays: a later design that dies takes nothing away.
    pub async fn record_strict(&self, problem_id: &str, passed: bool) -> Result<()> {
        sqlx::query(
            "INSERT INTO strict_results (problem_id, passed_at, attempts) VALUES (?1, ?2, 1)
             ON CONFLICT (problem_id) DO UPDATE SET
               attempts = attempts + 1,
               passed_at = COALESCE(passed_at, excluded.passed_at)",
        )
        .bind(problem_id)
        .bind(passed.then(now_ms))
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn strict_results(&self) -> Result<Vec<StrictRec>> {
        let rows = sqlx::query(STRICT).fetch_all(&self.pool).await?;
        rows.iter().map(strict_row).collect()
    }
}

#[cfg(test)]
mod tests {
    use crate::testutil::temp_dir;
    use crate::user::UserDb;

    #[tokio::test]
    async fn the_first_pass_stays_and_tries_count() {
        let db = UserDb::open(&temp_dir("strict").join("user.db"))
            .await
            .unwrap();
        db.record_strict("p", false).await.unwrap();
        let all = db.strict_results().await.unwrap();
        assert_eq!((all[0].passed_at, all[0].attempts), (None, 1));
        db.record_strict("p", true).await.unwrap();
        let first = db.strict_results().await.unwrap()[0].passed_at;
        assert!(first.is_some());
        db.record_strict("p", false).await.unwrap();
        let all = db.strict_results().await.unwrap();
        assert_eq!((all[0].passed_at, all[0].attempts), (first, 3));
    }
}
