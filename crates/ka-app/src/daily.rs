//! F3 daily kata (ADR 0029): one built-in problem, one twist and one estimation drill a day,
//! picked by the local date (`ka_core::daily`). A part is done by an Accepted submission (or an
//! estimate within its band) on that local day; the kata is done when every part is, and the day
//! is then kept in `user.db` with what it asked for. The streak counts days with a kata done.

use ka_core::daily::{kata, streak};
use ka_core::estimate::Drill;
use ka_core::problem::{Difficulty, ProblemDef};
use ka_core::resolve::local_day;
use ka_core::review::Day;
use ka_core::twist::twist_problem_id;
use serde::Serialize;

use crate::problems::pt;
use crate::{App, AppError, AppErrorCode, Result};

/// The longest time a timed kata keeps (a day); anything longer isn't a time.
const MAX_SECONDS: i64 = 86_400;

/// A problem or twist part of the kata.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DailyProblem {
    /// A problem id, or `<problem>~<twist>`: open it like a problem.
    pub id: String,
    pub number: u32,
    pub title: String,
    pub title_es: String,
    pub title_pt: Option<String>,
    /// For a twist: its base problem's title.
    pub base_title: Option<String>,
    pub base_title_es: Option<String>,
    pub base_title_pt: Option<String>,
    pub difficulty: Difficulty,
    /// Accepted today.
    pub done: bool,
}

/// The estimation part: the drill itself (no answer), answered on the kata's page.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DailyDrill {
    pub drill: Drill,
    pub problem_title: String,
    pub problem_title_es: String,
    pub problem_title_pt: Option<String>,
    /// Within its band today.
    pub done: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DailyKata {
    /// The local day, `YYYY-MM-DD`.
    pub day: String,
    pub problem: DailyProblem,
    pub twist: Option<DailyProblem>,
    pub drill: Option<DailyDrill>,
    /// Every part done today.
    pub done: bool,
    /// Days in a row with a kata done, ending today or yesterday.
    pub streak: u32,
    /// Days with a kata done, ever.
    pub days_done: u32,
    /// Today's timed kata, in seconds (a done kata only).
    pub seconds: Option<u32>,
    /// The fastest timed kata.
    pub best_seconds: Option<u32>,
}

fn bad_input(what: String) -> AppError {
    AppError::new(AppErrorCode::InvalidInput, what)
}

fn check_day(today: &str, tz_offset_min: i32) -> Result<Day> {
    let day = Day::parse(today).ok_or_else(|| bad_input(format!("bad local day {today:?}")))?;
    if !(-840..=840).contains(&tz_offset_min) {
        return Err(bad_input(format!("bad time zone offset {tz_offset_min}")));
    }
    Ok(day)
}

impl App {
    /// Today's kata for a user `tz_offset_min` minutes behind UTC (JavaScript's
    /// `getTimezoneOffset`), with what is done. A kata found done is kept (once) for the streak.
    pub async fn daily_kata(&self, today: &str, tz_offset_min: i32) -> Result<DailyKata> {
        let day = check_day(today, tz_offset_min)?;
        let mut rows = self.content()?.problems().await.map_err(AppError::from)?;
        rows.sort_by(|a, b| a.id.cmp(&b.id));
        let defs: Vec<ProblemDef> = rows
            .iter()
            .map(|r| {
                serde_json::from_str(&r.def)
                    .map_err(|e| AppError::new(AppErrorCode::Internal, format!("content.db: {e}")))
            })
            .collect::<Result<_>>()?;
        // Twists in (problem, twist) order, each with its problem's index.
        let twists: Vec<(usize, usize)> = defs
            .iter()
            .enumerate()
            .flat_map(|(p, d)| (0..d.twists.len()).map(move |t| (p, t)))
            .collect();
        let bases: Vec<usize> = twists.iter().map(|(p, _)| *p).collect();
        let mut drills = self.drills(None).await?;
        drills.sort_by(|a, b| (&a.problem_id, &a.id).cmp(&(&b.problem_id, &b.id)));
        let Some(k) = kata(day, rows.len(), &bases, drills.len()) else {
            return Err(AppError::new(
                AppErrorCode::NotFound,
                "no problems for a daily kata",
            ));
        };

        // What was done today, in the user's local days.
        let accepted: Vec<String> = self
            .user
            .accepted_times()
            .await
            .map_err(AppError::from)?
            .into_iter()
            .filter(|(_, at)| local_day(*at, tz_offset_min) == day)
            .map(|(id, _)| id)
            .collect();
        let estimated: Vec<(String, String)> = self
            .user
            .estimate_ok_times()
            .await
            .map_err(AppError::from)?
            .into_iter()
            .filter(|(_, _, at)| local_day(*at, tz_offset_min) == day)
            .map(|(p, d, _)| (p, d))
            .collect();

        let row = &rows[k.problem];
        let def = &defs[k.problem];
        let problem = DailyProblem {
            id: row.id.clone(),
            number: def.number,
            title: row.title_en.clone(),
            title_es: row.title_es.clone(),
            title_pt: pt(&row.title_pt),
            base_title: None,
            base_title_es: None,
            base_title_pt: None,
            difficulty: def.difficulty,
            done: accepted.contains(&row.id),
        };
        let twist = k.twist.map(|i| {
            let (p, t) = twists[i];
            let (base, tw) = (&rows[p], &defs[p].twists[t]);
            let id = twist_problem_id(&base.id, &tw.id);
            DailyProblem {
                done: accepted.contains(&id),
                id,
                number: defs[p].number,
                title: tw.title.clone(),
                title_es: tw.title_es.clone(),
                title_pt: pt(&tw.title_pt),
                base_title: Some(base.title_en.clone()),
                base_title_es: Some(base.title_es.clone()),
                base_title_pt: pt(&base.title_pt),
                difficulty: defs[p].difficulty,
            }
        });
        let drill = k.drill.map(|i| {
            let d = drills[i].clone();
            let base = rows.iter().find(|r| r.id == d.problem_id);
            DailyDrill {
                done: estimated
                    .iter()
                    .any(|(p, id)| p == &d.problem_id && id == &d.id),
                problem_title: base.map(|r| r.title_en.clone()).unwrap_or_default(),
                problem_title_es: base.map(|r| r.title_es.clone()).unwrap_or_default(),
                problem_title_pt: base.and_then(|r| pt(&r.title_pt)),
                drill: d,
            }
        });
        let done = problem.done
            && twist.as_ref().is_none_or(|t| t.done)
            && drill.as_ref().is_none_or(|d| d.done);
        if done {
            let drill_key = drill
                .as_ref()
                .map(|d| format!("{}/{}", d.drill.problem_id, d.drill.id));
            self.user
                .record_daily(
                    &day.iso(),
                    &problem.id,
                    twist.as_ref().map(|t| t.id.as_str()),
                    drill_key.as_deref(),
                )
                .await
                .map_err(AppError::from)?;
        }
        let days = self.user.daily_days().await.map_err(AppError::from)?;
        let done_days: Vec<Day> = days.iter().filter_map(|d| Day::parse(&d.day)).collect();
        let secs = |s: Option<i64>| s.and_then(|v| u32::try_from(v).ok());
        Ok(DailyKata {
            day: day.iso(),
            problem,
            twist,
            drill,
            done,
            streak: streak(&done_days, day),
            days_done: u32::try_from(days.len()).unwrap_or(u32::MAX),
            seconds: secs(
                days.iter()
                    .find(|d| d.day == day.iso())
                    .and_then(|d| d.seconds),
            ),
            best_seconds: secs(days.iter().filter_map(|d| d.seconds).min()),
        })
    }

    /// Keep a timed kata's clock for `today` (the first time, or a faster one). Refused when the
    /// day's kata isn't done.
    pub async fn daily_time(&self, today: &str, seconds: u32) -> Result<()> {
        let day = check_day(today, 0)?;
        if i64::from(seconds) > MAX_SECONDS {
            return Err(bad_input(format!("{seconds} s is longer than a day")));
        }
        if !self
            .user
            .set_daily_seconds(&day.iso(), i64::from(seconds))
            .await
            .map_err(AppError::from)?
        {
            return Err(bad_input(format!("the kata of {} isn't done", day.iso())));
        }
        Ok(())
    }

    /// Days in a row with a kata done, ending `today` or yesterday.
    pub async fn daily_streak(&self, today: &str) -> Result<u32> {
        let day = check_day(today, 0)?;
        let days = self.user.daily_days().await.map_err(AppError::from)?;
        let done: Vec<Day> = days.iter().filter_map(|d| Day::parse(&d.day)).collect();
        Ok(streak(&done, day))
    }
}
