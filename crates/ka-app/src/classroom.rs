//! N6: classroom mode. A teacher writes an assignment; a student imports it, solves, and
//! writes a hand-in with each design and what it measured; the teacher imports hand-ins and
//! this module judges every design again, so the results table shows what the designs earn,
//! not what the file says (ADR 0022). Files only: the desktop shell opens the dialogs.

use std::path::Path;

use ka_core::Design;
use ka_core::classroom::{
    ASSIGNMENT_FORMAT, Assignment, CLASSROOM_VERSION, HANDIN_FORMAT, HandIn, HandInEntry,
    MAX_CLASS_FILE_BYTES, RunClaim, check_assignment, check_handin, claim_matches,
};
use serde::{Deserialize, Serialize};

use crate::{App, AppError, AppErrorCode, Result};

/// What a teacher fills in; the app gives it an id and checks the problems exist.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AssignmentDraft {
    pub title: String,
    pub note: String,
    pub due: Option<String>,
    pub problems: Vec<String>,
    pub lessons: Vec<String>,
}

/// One problem of an assignment, as the student's or teacher's list shows it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ClassItem {
    pub problem_id: String,
    /// None when the problem isn't installed here (a pack the student lacks).
    pub title: Option<String>,
    pub title_es: Option<String>,
    /// This app's own progress on it: "solved", "attempted" or "new".
    pub status: String,
    pub best_score: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AssignmentView {
    pub assignment: Assignment,
    pub items: Vec<ClassItem>,
    pub added_at: i64,
    /// Teacher's view only: how many hand-ins were imported.
    pub handins: u32,
}

/// The app's own judgement of one handed-in design.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct HandInResult {
    pub problem_id: String,
    pub found: RunClaim,
    /// The file's claim matched this judgement.
    pub matches: bool,
}

/// One student's row in the results table (cells in the assignment's problem order).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct StudentRow {
    pub student: String,
    pub verified: bool,
    pub written_at: i64,
    pub cells: Vec<Option<HandInResult>>,
    pub solved: u32,
    pub total_score: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ClassResults {
    pub assignment: Assignment,
    pub items: Vec<ClassItem>,
    pub rows: Vec<StudentRow>,
}

/// What importing hand-ins did, per file.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct HandInImport {
    pub file: String,
    pub student: Option<String>,
    pub verified: bool,
    /// Why the file was refused (None when it was imported).
    pub error: Option<String>,
}

fn bad_file(m: impl Into<String>) -> AppError {
    AppError::new(AppErrorCode::InvalidFile, m.into())
}

fn read_capped(path: &Path) -> Result<Vec<u8>> {
    let len = std::fs::metadata(path).map_err(AppError::from)?.len();
    if len > MAX_CLASS_FILE_BYTES as u64 {
        return Err(AppError::new(
            AppErrorCode::FileTooLarge,
            path.display().to_string(),
        ));
    }
    std::fs::read(path).map_err(AppError::from)
}

fn verdict_name(v: ka_judge::Verdict) -> String {
    serde_json::to_value(v)
        .ok()
        .and_then(|v| v.as_str().map(str::to_owned))
        .unwrap_or_default()
}

fn claim_of(j: &ka_judge::Judgement) -> RunClaim {
    RunClaim {
        verdict: verdict_name(j.verdict),
        score: i64::from(j.score.total),
        p95_ms: j.tests.first().map_or(0.0, |t| t.p95_ms),
        error_rate: j.tests.first().map_or(0.0, |t| t.error_rate),
        cost_month: j.cost_month,
    }
}

fn slug(title: &str) -> String {
    let mut s = String::new();
    for c in title.to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            s.push(c);
        } else if !s.ends_with('-') && !s.is_empty() {
            s.push('-');
        }
    }
    let s: String = s.trim_end_matches('-').chars().take(40).collect();
    if s.is_empty() {
        "assignment".into()
    } else {
        s.trim_end_matches('-').to_owned()
    }
}

impl App {
    async fn class_items(&self, problems: &[String]) -> Result<Vec<ClassItem>> {
        let statuses = self.user.problem_statuses().await.map_err(AppError::from)?;
        let mut out = Vec::new();
        for id in problems {
            let row = self.problem_row(id).await.ok();
            let st = statuses.iter().find(|s| &s.problem_id == id);
            out.push(ClassItem {
                problem_id: id.clone(),
                title: row.as_ref().map(|r| r.title_en.clone()),
                title_es: row.as_ref().map(|r| r.title_es.clone()),
                status: st.map_or_else(|| "new".to_owned(), |s| s.status.clone()),
                best_score: st.map_or(0, |s| s.best_score),
            });
        }
        Ok(out)
    }

    /// A teacher's new assignment (kept, so hand-ins can be checked against it).
    pub async fn create_assignment(&self, draft: AssignmentDraft) -> Result<Assignment> {
        let a = Assignment {
            format: ASSIGNMENT_FORMAT.into(),
            version: CLASSROOM_VERSION,
            id: format!("{}-{}", slug(&draft.title), crate::now_ms()),
            title: draft.title.trim().to_owned(),
            note: draft.note.trim().to_owned(),
            due: draft.due.filter(|d| !d.trim().is_empty()),
            problems: draft.problems,
            lessons: draft.lessons,
        };
        check_assignment(&a).map_err(|e| AppError::new(AppErrorCode::InvalidInput, e))?;
        for p in &a.problems {
            self.problem_row(p).await?;
        }
        let body = serde_json::to_string(&a)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        self.user
            .put_assignment(&a.id, "teacher", &body)
            .await
            .map_err(AppError::from)?;
        Ok(a)
    }

    async fn stored_assignment(&self, id: &str, role: &str) -> Result<(Assignment, i64)> {
        let row = self
            .user
            .assignments(role)
            .await
            .map_err(AppError::from)?
            .into_iter()
            .find(|r| r.id == id)
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("assignment {id}")))?;
        let a = serde_json::from_str(&row.body)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        Ok((a, row.added_at))
    }

    /// The assignments of a role (`student` or `teacher`), newest first.
    pub async fn assignments(&self, role: &str) -> Result<Vec<AssignmentView>> {
        if role != "student" && role != "teacher" {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                format!("role {role}"),
            ));
        }
        let mut out = Vec::new();
        for row in self.user.assignments(role).await.map_err(AppError::from)? {
            let Ok(assignment) = serde_json::from_str::<Assignment>(&row.body) else {
                continue;
            };
            let handins = if role == "teacher" {
                u32::try_from(
                    self.user
                        .handins(&row.id)
                        .await
                        .map_err(AppError::from)?
                        .len(),
                )
                .unwrap_or(u32::MAX)
            } else {
                0
            };
            out.push(AssignmentView {
                items: self.class_items(&assignment.problems).await?,
                assignment,
                added_at: row.added_at,
                handins,
            });
        }
        Ok(out)
    }

    pub async fn delete_assignment(&self, id: &str, role: &str) -> Result<()> {
        self.user
            .delete_assignment(id, role)
            .await
            .map_err(AppError::from)
    }

    /// The assignment file's bytes (the shell writes them where the Save dialog says).
    pub async fn assignment_file(&self, id: &str) -> Result<Vec<u8>> {
        let (a, _) = self.stored_assignment(id, "teacher").await?;
        serde_json::to_vec_pretty(&a)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
    }

    /// A student imports an assignment file. Problems not installed here are kept (the list
    /// says so) so a pack can be installed afterwards.
    pub async fn import_assignment(&self, path: &Path) -> Result<AssignmentView> {
        let bytes = read_capped(path)?;
        let a: Assignment = serde_json::from_slice(&bytes).map_err(|e| bad_file(e.to_string()))?;
        if a.version > CLASSROOM_VERSION && a.format == ASSIGNMENT_FORMAT {
            return Err(AppError::new(
                AppErrorCode::NewerFileSchema,
                format!("assignment version {}", a.version),
            ));
        }
        check_assignment(&a).map_err(bad_file)?;
        let body = serde_json::to_string(&a)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        self.user
            .put_assignment(&a.id, "student", &body)
            .await
            .map_err(AppError::from)?;
        let (a, added_at) = self.stored_assignment(&a.id, "student").await?;
        Ok(AssignmentView {
            items: self.class_items(&a.problems).await?,
            assignment: a,
            added_at,
            handins: 0,
        })
    }

    async fn judge_now(&self, problem_id: &str, design: &Design) -> Result<ka_judge::Judgement> {
        let (def, ref_cost) = self.problem_for_judging(problem_id).await?;
        let registry = self.registry().clone();
        let design = design.clone();
        tokio::task::spawn_blocking(move || {
            crate::problems::judge_design(&def, &design, &registry, ref_cost)
        })
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
    }

    /// The student's hand-in for an assignment: their best accepted design of each problem
    /// (problems not solved yet are left out) with what it measures now.
    pub async fn handin_file(&self, assignment_id: &str, student: &str) -> Result<(Vec<u8>, u32)> {
        let (a, _) = self.stored_assignment(assignment_id, "student").await?;
        let mut entries = Vec::new();
        for p in &a.problems {
            let Some(design) = self.best_design(p).await? else {
                continue;
            };
            let j = self.judge_now(p, &design).await?;
            entries.push(HandInEntry {
                problem_id: p.clone(),
                design,
                claimed: claim_of(&j),
            });
        }
        let h = HandIn {
            format: HANDIN_FORMAT.into(),
            version: CLASSROOM_VERSION,
            assignment_id: a.id.clone(),
            assignment_title: a.title.clone(),
            student: student.trim().to_owned(),
            written_at: crate::now_ms(),
            entries,
        };
        check_handin(&h).map_err(|e| AppError::new(AppErrorCode::InvalidInput, e))?;
        let n = u32::try_from(h.entries.len()).unwrap_or(u32::MAX);
        let bytes = serde_json::to_vec(&h)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        Ok((bytes, n))
    }

    /// The teacher imports one hand-in file: every design is checked as an opened file is,
    /// then judged again here. A claim that doesn't match marks the hand-in unverified.
    pub async fn import_handin(&self, path: &Path) -> Result<HandInImport> {
        let file = path
            .file_name()
            .map(|f| f.to_string_lossy().into_owned())
            .unwrap_or_default();
        let bytes = read_capped(path)?;
        let h: HandIn = serde_json::from_slice(&bytes).map_err(|e| bad_file(e.to_string()))?;
        if h.version > CLASSROOM_VERSION && h.format == HANDIN_FORMAT {
            return Err(AppError::new(
                AppErrorCode::NewerFileSchema,
                format!("hand-in version {}", h.version),
            ));
        }
        check_handin(&h).map_err(bad_file)?;
        let (a, _) = self.stored_assignment(&h.assignment_id, "teacher").await?;
        let mut results = Vec::new();
        let mut verified = true;
        for e in &h.entries {
            if !a.problems.contains(&e.problem_id)
                || results
                    .iter()
                    .any(|r: &HandInResult| r.problem_id == e.problem_id)
            {
                return Err(bad_file(format!(
                    "{} isn't in the assignment",
                    e.problem_id
                )));
            }
            // The design must pass the `.kbarch` reader's checks like any opened file.
            let text = crate::kbarch::to_bytes(&e.design, self.registry())?;
            let design = crate::kbarch::parse(&text, self.registry())?;
            let found = claim_of(&self.judge_now(&e.problem_id, &design).await?);
            let matches = claim_matches(&e.claimed, &found);
            verified &= matches;
            results.push(HandInResult {
                problem_id: e.problem_id.clone(),
                found,
                matches,
            });
        }
        let row = ka_store::classroom::HandInRow {
            assignment_id: h.assignment_id.clone(),
            student: h.student.trim().to_owned(),
            body: String::from_utf8_lossy(&bytes).into_owned(),
            results: serde_json::to_string(&results)
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?,
            verified,
            written_at: h.written_at,
            added_at: crate::now_ms(),
        };
        self.user.put_handin(&row).await.map_err(AppError::from)?;
        Ok(HandInImport {
            file,
            student: Some(row.student),
            verified,
            error: None,
        })
    }

    /// The teacher's results table for an assignment.
    pub async fn class_results(&self, assignment_id: &str) -> Result<ClassResults> {
        let (a, _) = self.stored_assignment(assignment_id, "teacher").await?;
        let mut rows = Vec::new();
        for h in self
            .user
            .handins(assignment_id)
            .await
            .map_err(AppError::from)?
        {
            let results: Vec<HandInResult> = serde_json::from_str(&h.results).unwrap_or_default();
            let cells: Vec<Option<HandInResult>> = a
                .problems
                .iter()
                .map(|p| results.iter().find(|r| &r.problem_id == p).cloned())
                .collect();
            let solved = u32::try_from(
                cells
                    .iter()
                    .flatten()
                    .filter(|c| c.found.verdict == "accepted")
                    .count(),
            )
            .unwrap_or(0);
            let total_score = cells.iter().flatten().map(|c| c.found.score).sum();
            rows.push(StudentRow {
                student: h.student,
                verified: h.verified,
                written_at: h.written_at,
                cells,
                solved,
                total_score,
            });
        }
        Ok(ClassResults {
            items: self.class_items(&a.problems).await?,
            assignment: a,
            rows,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs_are_ids() {
        assert_eq!(slug("Caching week: 1!"), "caching-week-1");
        assert_eq!(slug("¡Ñ!"), "assignment");
    }

    #[tokio::test]
    async fn a_handin_round_trips_and_a_false_claim_is_caught() {
        let app = crate::problems::tests::app().await;
        let dir = crate::testutil::temp_dir("classroom");
        let a = app
            .create_assignment(AssignmentDraft {
                title: "Week 1".into(),
                note: "Read the brief twice.".into(),
                due: Some("2026-12-07".into()),
                problems: vec!["demo".into()],
                lessons: vec![],
            })
            .await
            .unwrap();
        assert!(a.id.starts_with("week-1-"));
        let missing = AssignmentDraft {
            title: "X".into(),
            note: String::new(),
            due: None,
            problems: vec!["nope".into()],
            lessons: vec![],
        };
        assert_eq!(
            app.create_assignment(missing).await.unwrap_err().code,
            AppErrorCode::NotFound
        );
        // The student imports the file and solves the problem.
        let file = dir.join("week.kbclass");
        std::fs::write(&file, app.assignment_file(&a.id).await.unwrap()).unwrap();
        let view = app.import_assignment(&file).await.unwrap();
        assert_eq!(view.items[0].status, "new");
        assert_eq!(
            app.handin_file(&a.id, "Ana").await.unwrap().1,
            0,
            "nothing solved yet"
        );
        let design = crate::problems::tests::design();
        let j = app.judge_now("demo", &design).await.unwrap();
        app.record_submission(&design, j.clone(), "2026-11-30")
            .await
            .unwrap();
        assert_eq!(
            app.assignments("student").await.unwrap()[0].items[0].status,
            "solved"
        );
        let (bytes, n) = app.handin_file(&a.id, "Ana").await.unwrap();
        assert_eq!(n, 1);
        // The teacher imports it: judged again, verified.
        let hf = dir.join("ana.kbhandin");
        std::fs::write(&hf, &bytes).unwrap();
        let imported = app.import_handin(&hf).await.unwrap();
        assert!(imported.verified);
        // A hand-in that claims a better cost than its design earns isn't verified, and the
        // table shows what was measured.
        let mut h: HandIn = serde_json::from_slice(&bytes).unwrap();
        h.student = "Bo".into();
        h.entries[0].claimed.cost_month /= 2.0;
        std::fs::write(&hf, serde_json::to_vec(&h).unwrap()).unwrap();
        assert!(!app.import_handin(&hf).await.unwrap().verified);
        let r = app.class_results(&a.id).await.unwrap();
        assert_eq!(
            r.rows
                .iter()
                .map(|r| (r.student.as_str(), r.verified))
                .collect::<Vec<_>>(),
            [("Ana", true), ("Bo", false)]
        );
        assert_eq!(
            r.rows[1].cells[0].as_ref().unwrap().found.cost_month,
            j.cost_month
        );
        assert_eq!(app.assignments("teacher").await.unwrap()[0].handins, 2);
        // A hand-in for an assignment this teacher didn't write is refused; so is a newer file.
        h.assignment_id = "nope".into();
        std::fs::write(&hf, serde_json::to_vec(&h).unwrap()).unwrap();
        assert_eq!(
            app.import_handin(&hf).await.unwrap_err().code,
            AppErrorCode::NotFound
        );
        h.assignment_id = a.id.clone();
        h.version = 2;
        std::fs::write(&hf, serde_json::to_vec(&h).unwrap()).unwrap();
        assert_eq!(
            app.import_handin(&hf).await.unwrap_err().code,
            AppErrorCode::NewerFileSchema
        );
        std::fs::write(&hf, b"{not json").unwrap();
        assert_eq!(
            app.import_handin(&hf).await.unwrap_err().code,
            AppErrorCode::InvalidFile
        );
    }
}
