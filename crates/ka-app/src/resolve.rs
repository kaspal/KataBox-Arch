//! F1 re-solve reminders (ADR 0027): which solved problems are due for a re-solve, derived
//! from the first solve and the Accepted submissions `user.db` already keeps.

use ka_core::Design;
use ka_core::problem::ProblemDef;
use ka_core::resolve::{GAPS, Schedule, local_day, schedule, twist_of_the_day};
use ka_core::review::Day;
use ka_core::twist::{split_twist_id, twist_problem_id};
use serde::Serialize;

use crate::problems::pt;
use crate::{App, AppError, AppErrorCode, Result};

/// How many upcoming re-solves the queue lists.
const UPCOMING: usize = 20;

/// A twist offered with a due problem: re-solve it starting from your own design.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ResolveTwist {
    /// `<problem>~<twist>`: open it like a problem.
    pub id: String,
    pub title: String,
    pub title_es: String,
    pub title_pt: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ResolveItem {
    pub problem_id: String,
    pub number: u32,
    pub title_en: String,
    pub title_es: String,
    pub title_pt: Option<String>,
    /// Re-solves done so far, out of `total`.
    pub done: u32,
    pub total: u32,
    /// The local day it is due, `YYYY-MM-DD`.
    pub due_on: String,
    /// Days past the due day (0 = due today); negative: days until it is due.
    pub days_late: i64,
    /// A twist to re-solve from your design, the same all day; None when the problem has none.
    pub twist: Option<ResolveTwist>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ResolveQueue {
    /// Due today or earlier: the most overdue first.
    pub due: Vec<ResolveItem>,
    /// The next ones, soonest first (at most 20).
    pub upcoming: Vec<ResolveItem>,
    /// Problems past their last re-solve.
    pub retired: u32,
}

fn bad_input(what: String) -> AppError {
    AppError::new(AppErrorCode::InvalidInput, what)
}

impl App {
    /// The re-solve queue on `today` (the user's local date) for a user `tz_offset_min` minutes
    /// behind UTC (JavaScript's `getTimezoneOffset`). Only built-in problems take part.
    pub async fn resolve_queue(&self, today: &str, tz_offset_min: i32) -> Result<ResolveQueue> {
        let today =
            Day::parse(today).ok_or_else(|| bad_input(format!("bad local day {today:?}")))?;
        if !(-840..=840).contains(&tz_offset_min) {
            return Err(bad_input(format!("bad time zone offset {tz_offset_min}")));
        }
        let statuses = self.user.problem_statuses().await.map_err(AppError::from)?;
        let accepted = self.user.accepted_times().await.map_err(AppError::from)?;
        let rows = self.content()?.problems().await.map_err(AppError::from)?;
        let mut due = Vec::new();
        let mut upcoming = Vec::new();
        let mut retired = 0;
        for row in &rows {
            let Some(first) = statuses
                .iter()
                .find(|s| s.problem_id == row.id && s.status == "solved")
                .and_then(|s| s.first_solved_at)
            else {
                continue;
            };
            // The problem's and its twists' Accepted submissions, as local days.
            let days: Vec<Day> = accepted
                .iter()
                .filter(|(pid, _)| {
                    pid == &row.id || split_twist_id(pid).is_some_and(|(base, _)| base == row.id)
                })
                .map(|(_, at)| local_day(*at, tz_offset_min))
                .collect();
            let (step, due_day) = match schedule(local_day(first, tz_offset_min), &days) {
                Schedule::Retired => {
                    retired += 1;
                    continue;
                }
                Schedule::Due { step, due } => (step, due),
            };
            let def: ProblemDef = serde_json::from_str(&row.def)
                .map_err(|e| AppError::new(AppErrorCode::Internal, format!("content.db: {e}")))?;
            let twist_ids: Vec<String> = def.twists.iter().map(|t| t.id.clone()).collect();
            let twist = twist_of_the_day(&row.id, &twist_ids, today)
                .and_then(|tid| def.twists.iter().find(|t| &t.id == tid))
                .map(|t| ResolveTwist {
                    id: twist_problem_id(&row.id, &t.id),
                    title: t.title.clone(),
                    title_es: t.title_es.clone(),
                    title_pt: pt(&t.title_pt),
                });
            let item = ResolveItem {
                problem_id: row.id.clone(),
                number: def.number,
                title_en: row.title_en.clone(),
                title_es: row.title_es.clone(),
                title_pt: pt(&row.title_pt),
                done: u32::try_from(step).unwrap_or(0),
                total: u32::try_from(GAPS.len()).unwrap_or(0),
                due_on: due_day.iso(),
                days_late: today.0 - due_day.0,
                twist,
            };
            if item.days_late >= 0 {
                due.push(item);
            } else {
                upcoming.push(item);
            }
        }
        due.sort_by(|a, b| b.days_late.cmp(&a.days_late).then(a.number.cmp(&b.number)));
        upcoming.sort_by(|a, b| b.days_late.cmp(&a.days_late).then(a.number.cmp(&b.number)));
        upcoming.truncate(UPCOMING);
        Ok(ResolveQueue {
            due,
            upcoming,
            retired,
        })
    }

    /// F1: the design to start a twist re-solve from: the problem's best Accepted submission.
    pub async fn resolve_design(&self, problem_id: &str) -> Result<Option<Design>> {
        let Some(id) = self
            .user
            .problem_statuses()
            .await
            .map_err(AppError::from)?
            .into_iter()
            .find(|s| s.problem_id == problem_id && s.status == "solved")
            .and_then(|s| s.best_submission_id)
        else {
            return Ok(None);
        };
        let Some(sub) = self.user.submission(id).await.map_err(AppError::from)? else {
            return Ok(None);
        };
        // A design that no longer reads (an older format) just means starting from scratch.
        Ok(serde_json::from_str::<Design>(&sub.design).ok())
    }
}

#[cfg(test)]
mod tests {
    use crate::problems::judge_design;
    use crate::problems::tests::{app, design};
    use ka_core::resolve::local_day;

    fn now_ms() -> i64 {
        let d = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap();
        i64::try_from(d.as_millis()).unwrap()
    }

    #[tokio::test]
    async fn a_solved_problem_comes_back_three_days_later_with_its_design() {
        let app = app().await;
        let today = local_day(now_ms(), 0);
        // Nothing solved: nothing due.
        let q = app.resolve_queue(&today.iso(), 0).await.unwrap();
        assert!(q.due.is_empty() && q.upcoming.is_empty());
        assert_eq!(app.resolve_design("demo").await.unwrap(), None);

        let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let j = judge_design(&def, &design(), app.registry(), ref_cost);
        assert_eq!(j.verdict, ka_judge::Verdict::Accepted);
        app.record_submission(&design(), j, &today.iso())
            .await
            .unwrap();

        let q = app.resolve_queue(&today.iso(), 0).await.unwrap();
        assert!(q.due.is_empty());
        assert_eq!(q.upcoming.len(), 1);
        let item = &q.upcoming[0];
        assert_eq!(
            (item.problem_id.as_str(), item.done, item.total),
            ("demo", 0, 5)
        );
        assert_eq!(item.days_late, -3);
        assert_eq!(item.due_on, today.plus(3).iso());

        let q = app.resolve_queue(&today.plus(4).iso(), 0).await.unwrap();
        assert_eq!(q.due.len(), 1);
        assert_eq!(q.due[0].days_late, 1);
        assert!(q.due[0].twist.is_none());

        let mine = app
            .resolve_design("demo")
            .await
            .unwrap()
            .expect("the best design");
        assert_eq!(mine.nodes.len(), design().nodes.len());
    }

    #[tokio::test]
    async fn a_bad_day_or_offset_is_refused() {
        let app = app().await;
        for (day, off) in [("2026-13-01", 0), ("yesterday", 0), ("2026-12-05", 900)] {
            let e = app.resolve_queue(day, off).await.unwrap_err();
            assert_eq!(e.code, crate::AppErrorCode::InvalidInput);
        }
    }
}
