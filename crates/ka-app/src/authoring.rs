//! N5: problems written in the app's editor, kept as JSON files in the data folder
//! (`authoring/<id>.json`). Rust checks every draft it saves; `ka-pack` (called by the desktop
//! shell) verifies and packs them (ADR 0021).

use std::path::PathBuf;

use ka_core::author::ProblemDraft;
use serde::Serialize;

use crate::{App, AppError, AppErrorCode, Result};

/// The most a draft file may hold (two designs and the texts).
pub const MAX_DRAFT_BYTES: usize = 4 * 1024 * 1024;

/// One draft in the editor's list.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DraftSummary {
    pub id: String,
    pub title: String,
    pub title_es: String,
    pub updated_at: i64,
    pub has_reference: bool,
    pub has_naive: bool,
}

fn bad(m: impl Into<String>) -> AppError {
    AppError::new(AppErrorCode::InvalidInput, m.into())
}

/// A draft's id: 3–40 lowercase letters, digits and `-`, starting with a letter (a problem id).
pub fn valid_id(id: &str) -> bool {
    (3..=40).contains(&id.len())
        && id.starts_with(|c: char| c.is_ascii_lowercase())
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !id.ends_with('-')
        && !id.contains("--")
}

impl App {
    /// The folder drafts live in (created on first use).
    pub fn authoring_dir(&self) -> Result<PathBuf> {
        let dir = self.data_dir.join("authoring");
        std::fs::create_dir_all(&dir)
            .map_err(|e| AppError::new(AppErrorCode::Io, e.to_string()))?;
        Ok(dir)
    }

    fn draft_path(&self, id: &str) -> Result<PathBuf> {
        if !valid_id(id) {
            return Err(bad(format!("bad problem id {id:?}")));
        }
        Ok(self.authoring_dir()?.join(format!("{id}.json")))
    }

    /// Every draft, newest first.
    pub fn list_drafts(&self) -> Result<Vec<DraftSummary>> {
        let mut out = Vec::new();
        for e in std::fs::read_dir(self.authoring_dir()?)
            .map_err(|e| AppError::new(AppErrorCode::Io, e.to_string()))?
        {
            let p = e
                .map_err(|e| AppError::new(AppErrorCode::Io, e.to_string()))?
                .path();
            if p.extension().and_then(|x| x.to_str()) != Some("json") {
                continue;
            }
            let Some(id) = p.file_stem().and_then(|s| s.to_str()) else {
                continue;
            };
            if let Ok(d) = self.load_draft(id) {
                out.push(DraftSummary {
                    id: d.id.clone(),
                    title: d.title.clone(),
                    title_es: d.title_es.clone(),
                    updated_at: d.updated_at,
                    has_reference: d.reference.is_some(),
                    has_naive: d.naive.is_some(),
                });
            }
        }
        out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at).then(a.id.cmp(&b.id)));
        Ok(out)
    }

    pub fn load_draft(&self, id: &str) -> Result<ProblemDraft> {
        let p = self.draft_path(id)?;
        let bytes = std::fs::read(&p)
            .map_err(|_| AppError::new(AppErrorCode::NotFound, format!("draft {id}")))?;
        if bytes.len() > MAX_DRAFT_BYTES {
            return Err(AppError::new(
                AppErrorCode::FileTooLarge,
                format!("draft {id}"),
            ));
        }
        serde_json::from_slice(&bytes).map_err(|e| bad(format!("draft {id}: {e}")))
    }

    /// Start a draft (refused if the id is taken by a draft or a built-in problem).
    pub async fn new_draft(&self, id: &str) -> Result<ProblemDraft> {
        let p = self.draft_path(id)?;
        if p.exists() {
            return Err(bad(format!("a draft {id} exists")));
        }
        if self.problem_row(id).await.is_ok() {
            return Err(bad(format!("{id} is a built-in problem")));
        }
        let d = ProblemDraft::new(id);
        self.save_draft_file(&d)?;
        Ok(d)
    }

    /// Save a draft. Its designs are checked as any opened file is; numbers must be sane.
    pub fn save_draft_file(&self, draft: &ProblemDraft) -> Result<ProblemDraft> {
        let p = self.draft_path(&draft.id)?;
        for d in [&draft.reference, &draft.naive].into_iter().flatten() {
            let bytes = crate::kbarch::to_bytes(d, &self.registry)?;
            crate::kbarch::parse(&bytes, &self.registry)?;
        }
        let n = &draft.nfr;
        let sane = n.peak_rps > 0.0
            && n.peak_rps <= 1e6
            && n.p95_ms > 0.0
            && (0.5..=1.0).contains(&n.availability)
            && n.budget_usd > 0.0
            && (0.0..=0.1).contains(&draft.error_rate)
            && !draft.request_types.is_empty()
            && draft.request_types.len() <= 12
            && (1..=10).contains(&draft.tests.len());
        if !sane {
            return Err(bad("the numbers are out of range"));
        }
        let mut d = draft.clone();
        d.updated_at = crate::now_ms();
        let json = serde_json::to_vec_pretty(&d).map_err(|e| bad(e.to_string()))?;
        if json.len() > MAX_DRAFT_BYTES {
            return Err(AppError::new(AppErrorCode::FileTooLarge, "draft too large"));
        }
        std::fs::write(&p, json).map_err(|e| AppError::new(AppErrorCode::Io, e.to_string()))?;
        Ok(d)
    }

    pub fn delete_draft(&self, id: &str) -> Result<()> {
        let p = self.draft_path(id)?;
        if p.exists() {
            std::fs::remove_file(p).map_err(|e| AppError::new(AppErrorCode::Io, e.to_string()))?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;

    #[test]
    fn ids_are_problem_ids() {
        for ok in ["my-cache", "abc", "a1-b2"] {
            assert!(valid_id(ok), "{ok}");
        }
        for bad in ["ab", "1abc", "Abc", "a--b", "a-", "../x", "a b"] {
            assert!(!valid_id(bad), "{bad}");
        }
    }

    #[tokio::test]
    async fn drafts_are_saved_listed_and_deleted() {
        let dir = temp_dir("authoring");
        let app = App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: None,
            packs_dir: None,
        })
        .await
        .unwrap();
        let mut d = app.new_draft("my-cache").await.unwrap();
        assert!(app.new_draft("my-cache").await.is_err(), "taken");
        d.title = "My cache".into();
        let saved = app.save_draft_file(&d).unwrap();
        assert!(saved.updated_at > 0);
        assert_eq!(app.load_draft("my-cache").unwrap().title, "My cache");
        let list = app.list_drafts().unwrap();
        assert_eq!(list.len(), 1);
        assert!(!list[0].has_reference);
        // Out-of-range numbers are refused.
        let mut bad = d.clone();
        bad.nfr.peak_rps = 0.0;
        assert!(app.save_draft_file(&bad).is_err());
        app.delete_draft("my-cache").unwrap();
        assert!(app.list_drafts().unwrap().is_empty());
        assert_eq!(
            app.load_draft("my-cache").unwrap_err().code,
            AppErrorCode::NotFound
        );
    }
}
