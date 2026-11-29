//! Interview mode (I3): the brief's answers to the requirement questions, and the debrief (the
//! design judged on every test, then `ka_core::interview::rubric`). An interview never counts as
//! a submission; it leaves an `interview` read mark (badges).

use ka_core::interview::{
    AnswerItem, FailedTest, InterviewAnswer, InterviewAsk, InterviewRubric, Judged, rubric,
};
use ka_core::{ComponentKind, Design};
use ka_judge::Verdict;

use crate::{App, Result};

/// The brief's answer to each question, from the problem's definition.
pub fn answers(def: &ka_core::problem::ProblemDef) -> Vec<InterviewAnswer> {
    let num = |ask, v: f64, unit: &str| InterviewAnswer {
        ask,
        value: Some(v),
        unit: Some(unit.into()),
        items: Vec::new(),
    };
    InterviewAsk::ALL
        .into_iter()
        .map(|ask| match ask {
            InterviewAsk::PeakRps => num(ask, def.nfr.peak_rps, "rps"),
            InterviewAsk::ReadMix => match def.nfr.read_ratio {
                Some(r) => num(ask, r, "share"),
                None => InterviewAnswer {
                    ask,
                    value: None,
                    unit: None,
                    items: Vec::new(),
                },
            },
            InterviewAsk::LatencyTarget => num(ask, def.nfr.p95_ms, "ms"),
            InterviewAsk::Availability => num(ask, def.nfr.availability, "share"),
            InterviewAsk::Budget => num(ask, def.nfr.budget_usd, "usd_month"),
            InterviewAsk::RequestTypes => InterviewAnswer {
                ask,
                value: None,
                unit: None,
                items: def
                    .request_types
                    .iter()
                    .map(|r| AnswerItem {
                        name: r.name.clone().unwrap_or_else(|| r.id.clone()),
                        name_es: r
                            .name_es
                            .clone()
                            .or_else(|| r.name.clone())
                            .unwrap_or_else(|| r.id.clone()),
                        value: r.share,
                    })
                    .collect(),
            },
            InterviewAsk::Externals => InterviewAnswer {
                ask,
                // "None": an empty list with a value of 0 says so.
                value: def.externals.is_empty().then_some(0.0),
                unit: None,
                items: def
                    .externals
                    .iter()
                    .map(|e| AnswerItem {
                        name: e.name.clone(),
                        name_es: e.name.clone(),
                        value: e.median_ms,
                    })
                    .collect(),
            },
            _ => InterviewAnswer {
                ask,
                value: None,
                unit: None,
                items: Vec::new(),
            },
        })
        .collect()
}

impl App {
    /// The brief's answers for a problem's interview.
    pub async fn interview_answers(&self, id: &str) -> Result<Vec<InterviewAnswer>> {
        Ok(answers(&self.problem_def(id).await?))
    }

    /// Score an interview from its judgement (the command judges the design as Submit does;
    /// nothing is recorded as a submission), then the rubric. Leaves an `interview` read mark.
    pub async fn interview_rubric(
        &self,
        id: &str,
        design: &Design,
        asked: Vec<InterviewAsk>,
        judgement: &ka_judge::Judgement,
    ) -> Result<InterviewRubric> {
        let row = self.problem_row(id).await?;
        let def = self.problem_def(id).await?;
        let key_pieces = crate::problems::key_pieces(&row.reference);
        let mut design_kinds: Vec<ComponentKind> = design.nodes.iter().map(|n| n.kind).collect();
        design_kinds.dedup();
        let failed_tests = judgement
            .tests
            .iter()
            .filter(|t| t.verdict != Verdict::Accepted)
            .map(|t| FailedTest {
                id: t.id.clone(),
                name: t.name.clone(),
                name_es: t.name_es.clone(),
                hidden: t.hidden,
            })
            .collect();
        let r = rubric(
            &asked,
            &Judged {
                failed_tests,
                tests_total: judgement.tests.len() as u32,
                cost_month: judgement.cost_month,
                budget: def.nfr.budget_usd,
                key_pieces: &key_pieces,
                design_kinds: &design_kinds,
            },
        );
        self.user
            .set_read("interview", id, true)
            .await
            .map_err(crate::AppError::from)?;
        Ok(r)
    }
}
