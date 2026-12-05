//! F3 daily kata (ADR 0029): the days it was done, and the estimation checks it reads.

use sqlx::Row;

use crate::user::UserDb;
use crate::{Result, now_ms};

/// A day the daily kata was done.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DailyDay {
    /// The user's local date, `YYYY-MM-DD`.
    pub day: String,
    pub problem_id: String,
    pub twist_id: Option<String>,
    pub drill: Option<String>,
    pub done_at: i64,
    /// The clock's time when it was done timed.
    pub seconds: Option<i64>,
}

impl UserDb {
    /// Every day the kata was done, oldest first.
    pub async fn daily_days(&self) -> Result<Vec<DailyDay>> {
        let rows = sqlx::query(
            "SELECT day, problem_id, twist_id, drill, done_at, seconds FROM daily_days ORDER BY day",
        )
        .fetch_all(&self.pool)
        .await?;
        rows.into_iter()
            .map(|r| {
                Ok(DailyDay {
                    day: r.try_get("day")?,
                    problem_id: r.try_get("problem_id")?,
                    twist_id: r.try_get("twist_id")?,
                    drill: r.try_get("drill")?,
                    done_at: r.try_get("done_at")?,
                    seconds: r.try_get("seconds")?,
                })
            })
            .collect()
    }

    /// Record `day` as done with what it asked for; false when it already was.
    pub async fn record_daily(
        &self,
        day: &str,
        problem_id: &str,
        twist_id: Option<&str>,
        drill: Option<&str>,
    ) -> Result<bool> {
        let r = sqlx::query(
            "INSERT OR IGNORE INTO daily_days (day, problem_id, twist_id, drill, done_at, seconds)
             VALUES (?, ?, ?, ?, ?, NULL)",
        )
        .bind(day)
        .bind(problem_id)
        .bind(twist_id)
        .bind(drill)
        .bind(now_ms())
        .execute(&self.pool)
        .await?;
        Ok(r.rows_affected() == 1)
    }

    /// Keep a timed kata's clock on a done day: the first time, or a faster one. False when the
    /// day isn't done.
    pub async fn set_daily_seconds(&self, day: &str, seconds: i64) -> Result<bool> {
        let r = sqlx::query(
            "UPDATE daily_days SET seconds = ?
             WHERE day = ? AND (seconds IS NULL OR seconds > ?)",
        )
        .bind(seconds)
        .bind(day)
        .bind(seconds)
        .execute(&self.pool)
        .await?;
        if r.rows_affected() == 1 {
            return Ok(true);
        }
        let exists: i64 = sqlx::query_scalar("SELECT count(*) FROM daily_days WHERE day = ?")
            .bind(day)
            .fetch_one(&self.pool)
            .await?;
        Ok(exists == 1)
    }

    /// When each estimation check within its band was made: (problem, drill, time).
    pub async fn estimate_ok_times(&self) -> Result<Vec<(String, String, i64)>> {
        let rows = sqlx::query("SELECT problem_id, drill_id, at FROM estimates WHERE ok = 1")
            .fetch_all(&self.pool)
            .await?;
        rows.into_iter()
            .map(|r| {
                Ok((
                    r.try_get("problem_id")?,
                    r.try_get("drill_id")?,
                    r.try_get("at")?,
                ))
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use crate::testutil::temp_dir;
    use crate::user::UserDb;

    #[tokio::test]
    async fn a_done_day_is_kept_once_with_its_fastest_time() {
        let dir = temp_dir("daily");
        let db = UserDb::open(&dir.join("user.db")).await.unwrap();
        assert!(db.daily_days().await.unwrap().is_empty());
        // No time for a day that isn't done.
        assert!(!db.set_daily_seconds("2026-12-05", 600).await.unwrap());
        assert!(
            db.record_daily(
                "2026-12-05",
                "url-shortener",
                Some("pastebin~burst"),
                Some("chat/qps")
            )
            .await
            .unwrap()
        );
        assert!(
            !db.record_daily("2026-12-05", "x", None, None)
                .await
                .unwrap()
        );
        assert!(db.set_daily_seconds("2026-12-05", 900).await.unwrap());
        assert!(db.set_daily_seconds("2026-12-05", 600).await.unwrap());
        // A slower time keeps the faster one.
        assert!(db.set_daily_seconds("2026-12-05", 1200).await.unwrap());
        let days = db.daily_days().await.unwrap();
        assert_eq!(days.len(), 1);
        assert_eq!(days[0].problem_id, "url-shortener");
        assert_eq!(days[0].twist_id.as_deref(), Some("pastebin~burst"));
        assert_eq!(days[0].seconds, Some(600));
    }
}
