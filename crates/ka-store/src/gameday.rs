//! Finished game-day drills in `user.db` (migration 0010, N7). The seed and the actions
//! replay a drill exactly; the score parts feed the list and the best score.

use serde::Serialize;
use sqlx::Row;

use crate::user::UserDb;
use crate::{Result, now_ms};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DrillResultRow {
    pub id: i64,
    pub drill_id: String,
    pub seed: u32,
    /// The actions as JSON (`[{at_s, mitigation}]`), as the app wrote them.
    pub actions: String,
    pub points: u32,
    pub notice_s: Option<f64>,
    pub mitigate_s: Option<f64>,
    pub error_share: f64,
    pub cost_month: f64,
    pub finished_at: i64,
}

impl UserDb {
    /// Keep a finished drill; returns its id.
    #[allow(clippy::too_many_arguments)]
    pub async fn record_drill(
        &self,
        drill_id: &str,
        seed: u32,
        actions: &str,
        points: u32,
        notice_s: Option<f64>,
        mitigate_s: Option<f64>,
        error_share: f64,
        cost_month: f64,
    ) -> Result<i64> {
        let r = sqlx::query(
            "INSERT INTO gameday_results (drill_id, seed, actions, points, notice_s, mitigate_s, error_share, cost_month, finished_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(drill_id)
        .bind(i64::from(seed))
        .bind(actions)
        .bind(i64::from(points))
        .bind(notice_s)
        .bind(mitigate_s)
        .bind(error_share)
        .bind(cost_month)
        .bind(now_ms())
        .execute(&self.pool)
        .await?;
        Ok(r.last_insert_rowid())
    }

    /// Finished drills, newest first (one drill, or all).
    pub async fn drill_results(&self, drill_id: Option<&str>) -> Result<Vec<DrillResultRow>> {
        let rows = sqlx::query(
            "SELECT id, drill_id, seed, actions, points, notice_s, mitigate_s, error_share, cost_month, finished_at
             FROM gameday_results WHERE ?1 IS NULL OR drill_id = ?1 ORDER BY finished_at DESC, id DESC",
        )
        .bind(drill_id)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(DrillResultRow {
                    id: r.try_get("id")?,
                    drill_id: r.try_get("drill_id")?,
                    seed: u32::try_from(r.try_get::<i64, _>("seed")?).unwrap_or(0),
                    actions: r.try_get("actions")?,
                    points: u32::try_from(r.try_get::<i64, _>("points")?).unwrap_or(0),
                    notice_s: r.try_get("notice_s")?,
                    mitigate_s: r.try_get("mitigate_s")?,
                    error_share: r.try_get("error_share")?,
                    cost_month: r.try_get("cost_month")?,
                    finished_at: r.try_get("finished_at")?,
                })
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::temp_dir;

    #[tokio::test]
    async fn drills_are_kept_newest_first() {
        let db = UserDb::open(&temp_dir("gameday").join("user.db"))
            .await
            .unwrap();
        let a = db
            .record_drill("bad-deploy", 1, "[]", 10, None, None, 0.3, 700.0)
            .await
            .unwrap();
        let b = db
            .record_drill(
                "bad-deploy",
                2,
                "[{\"at_s\":44.0,\"mitigation\":\"rollback\"}]",
                94,
                Some(3.0),
                Some(8.0),
                0.03,
                705.0,
            )
            .await
            .unwrap();
        db.record_drill("retry-storm", 1, "[]", 5, None, None, 0.5, 900.0)
            .await
            .unwrap();
        let rows = db.drill_results(Some("bad-deploy")).await.unwrap();
        assert_eq!(rows.iter().map(|r| r.id).collect::<Vec<_>>(), [b, a]);
        assert_eq!(rows[0].mitigate_s, Some(8.0));
        assert_eq!(db.drill_results(None).await.unwrap().len(), 3);
    }
}
