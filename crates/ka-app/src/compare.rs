//! A8.3: what a design's monthly cost is made of, card by card, for the results' run compare
//! (a cost waterfall from one run to the next). The cost a judgement shows comes from the
//! problem's first test; this runs that same test (same seed and options, so the same numbers)
//! and keeps each card's share. Judging is untouched.

use ka_core::{ComponentKind, Design};
use serde::Serialize;

use crate::{App, AppError, AppErrorCode, Result};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CardCost {
    pub id: String,
    pub kind: ComponentKind,
    pub cost_month: f64,
}

/// Each card's monthly cost on `problem`'s first test (pure; the command runs it off the
/// async runtime).
pub fn card_costs(
    problem: &ka_core::problem::ProblemDef,
    design: &Design,
    registry: &ka_core::Registry,
) -> Result<Vec<CardCost>> {
    let test = problem
        .tests
        .first()
        .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "the problem has no tests"))?;
    let r = ka_judge::run_test(problem, test, design, registry)
        .map_err(|e| AppError::new(AppErrorCode::InvalidDesign, format!("{e:?}")))?;
    Ok(r.nodes
        .iter()
        .map(|n| CardCost {
            id: n.id.clone(),
            kind: n.kind,
            cost_month: n.cost_month,
        })
        .collect())
}

impl App {
    /// The problem definition a cost breakdown runs on.
    pub async fn costs_problem(&self, id: &str) -> Result<ka_core::problem::ProblemDef> {
        self.problem_def(id).await
    }
}
