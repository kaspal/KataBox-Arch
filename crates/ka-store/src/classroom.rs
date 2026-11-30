//! Classroom mode in `user.db` (migration 0009, N6): assignments a student imported or a
//! teacher wrote, and the hand-ins a teacher imported with the app's own judgement of them.
//! The JSON bodies are checked by the app before they get here.

use sqlx::Row;

use crate::user::UserDb;
use crate::{Result, now_ms};

/// One stored assignment (`role` is `student` or `teacher`).
#[derive(Debug, Clone, PartialEq)]
pub struct AssignmentRow {
    pub id: String,
    pub role: String,
    pub body: String,
    pub added_at: i64,
}

/// One stored hand-in.
#[derive(Debug, Clone, PartialEq)]
pub struct HandInRow {
    pub assignment_id: String,
    pub student: String,
    pub body: String,
    pub results: String,
    pub verified: bool,
    pub written_at: i64,
    pub added_at: i64,
}

impl UserDb {
    /// Keep an assignment (a newer copy with the same id and role replaces it).
    pub async fn put_assignment(&self, id: &str, role: &str, body: &str) -> Result<()> {
        sqlx::query(
            "INSERT INTO class_assignments (id, role, body, added_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT (id, role) DO UPDATE SET body = excluded.body, added_at = excluded.added_at",
        )
        .bind(id)
        .bind(role)
        .bind(body)
        .bind(now_ms())
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// Assignments for a role, newest first.
    pub async fn assignments(&self, role: &str) -> Result<Vec<AssignmentRow>> {
        let rows = sqlx::query(
            "SELECT id, role, body, added_at FROM class_assignments WHERE role = ? ORDER BY added_at DESC, id",
        )
        .bind(role)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(AssignmentRow {
                    id: r.try_get("id")?,
                    role: r.try_get("role")?,
                    body: r.try_get("body")?,
                    added_at: r.try_get("added_at")?,
                })
            })
            .collect()
    }

    /// Forget an assignment (and, for a teacher's, the hand-ins imported for it).
    pub async fn delete_assignment(&self, id: &str, role: &str) -> Result<()> {
        let mut tx = self.pool.begin().await?;
        sqlx::query("DELETE FROM class_assignments WHERE id = ? AND role = ?")
            .bind(id)
            .bind(role)
            .execute(&mut *tx)
            .await?;
        if role == "teacher" {
            sqlx::query("DELETE FROM class_handins WHERE assignment_id = ?")
                .bind(id)
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await?;
        Ok(())
    }

    /// Keep a hand-in (one per student and assignment; a newer one replaces it).
    pub async fn put_handin(&self, h: &HandInRow) -> Result<()> {
        sqlx::query(
            "INSERT INTO class_handins (assignment_id, student, body, results, verified, written_at, added_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT (assignment_id, student) DO UPDATE SET body = excluded.body,
               results = excluded.results, verified = excluded.verified,
               written_at = excluded.written_at, added_at = excluded.added_at",
        )
        .bind(&h.assignment_id)
        .bind(&h.student)
        .bind(&h.body)
        .bind(&h.results)
        .bind(i64::from(h.verified))
        .bind(h.written_at)
        .bind(h.added_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    /// The hand-ins of an assignment, by student name.
    pub async fn handins(&self, assignment_id: &str) -> Result<Vec<HandInRow>> {
        let rows = sqlx::query(
            "SELECT assignment_id, student, body, results, verified, written_at, added_at
             FROM class_handins WHERE assignment_id = ? ORDER BY student COLLATE NOCASE, student",
        )
        .bind(assignment_id)
        .fetch_all(&self.pool)
        .await?;
        rows.iter()
            .map(|r| {
                Ok(HandInRow {
                    assignment_id: r.try_get("assignment_id")?,
                    student: r.try_get("student")?,
                    body: r.try_get("body")?,
                    results: r.try_get("results")?,
                    verified: r.try_get::<i64, _>("verified")? != 0,
                    written_at: r.try_get("written_at")?,
                    added_at: r.try_get("added_at")?,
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
    async fn assignments_and_handins_round_trip() {
        let dir = temp_dir("classroom");
        let db = UserDb::open(&dir.join("user.db")).await.unwrap();
        db.put_assignment("caching-1", "teacher", "{\"v\":1}")
            .await
            .unwrap();
        db.put_assignment("caching-1", "teacher", "{\"v\":2}")
            .await
            .unwrap();
        db.put_assignment("caching-1", "student", "{\"v\":1}")
            .await
            .unwrap();
        let t = db.assignments("teacher").await.unwrap();
        assert_eq!(t.len(), 1);
        assert_eq!(t[0].body, "{\"v\":2}");
        let h = HandInRow {
            assignment_id: "caching-1".into(),
            student: "Ana".into(),
            body: "{}".into(),
            results: "[]".into(),
            verified: true,
            written_at: 1,
            added_at: 2,
        };
        db.put_handin(&h).await.unwrap();
        db.put_handin(&HandInRow {
            verified: false,
            ..h.clone()
        })
        .await
        .unwrap();
        db.put_handin(&HandInRow {
            student: "bo".into(),
            ..h.clone()
        })
        .await
        .unwrap();
        let hs = db.handins("caching-1").await.unwrap();
        assert_eq!(
            hs.iter().map(|h| h.student.as_str()).collect::<Vec<_>>(),
            ["Ana", "bo"]
        );
        assert!(!hs[0].verified, "the newer hand-in replaced the first");
        db.delete_assignment("caching-1", "teacher").await.unwrap();
        assert!(db.handins("caching-1").await.unwrap().is_empty());
        assert_eq!(db.assignments("student").await.unwrap().len(), 1);
    }
}
