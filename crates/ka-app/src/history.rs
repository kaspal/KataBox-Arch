//! Progress → History (U1): the newest runs judged, lessons played to the end and interviews
//! finished. Ids and times only; the UI names them from the lists it already has.

use serde::Serialize;

use crate::{App, AppError, Result};

/// How many entries of each kind History shows.
pub const HISTORY_LIMIT: i64 = 30;

/// A lesson or interview, and when it was last done (UTC ms).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct HistoryItem {
    pub id: String,
    pub at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct History {
    /// Judged submissions, newest first.
    pub runs: Vec<ka_store::SubmissionSummary>,
    pub lessons: Vec<HistoryItem>,
    pub interviews: Vec<HistoryItem>,
}

impl App {
    pub async fn history(&self) -> Result<History> {
        let dated = |v: Vec<(String, i64)>| {
            v.into_iter()
                .map(|(id, at)| HistoryItem { id, at })
                .collect()
        };
        Ok(History {
            runs: self
                .user
                .recent_submissions(HISTORY_LIMIT)
                .await
                .map_err(AppError::from)?,
            lessons: dated(
                self.user
                    .reads_dated("sample", HISTORY_LIMIT)
                    .await
                    .map_err(AppError::from)?,
            ),
            interviews: dated(
                self.user
                    .reads_dated("interview", HISTORY_LIMIT)
                    .await
                    .map_err(AppError::from)?,
            ),
        })
    }
}
