//! A9.4 the AI interviewer: a 45-minute mock interview on a Set 1 or Set 2 problem, one question
//! at a time, then the judge's Submit and an AI debrief beside it.
//!
//! - **The clock is the app's.** Phases follow the elapsed time (requirements 5, estimates 5,
//!   design 20, deep dive 10, wrap-up 5 minutes), less the paused time; pauses are logged and go
//!   into the debrief. "Move on" jumps to the start of the next phase, and the interview gets
//!   shorter by what was left. The model hears the phase with every turn, and its turn is filed
//!   under that phase whatever it answers: the clock leads.
//! - **Each turn** sends the transcript so far, the full design (plus what changed since the
//!   design the model last saw, when anything did) and the clock. The model may
//!   only highlight cards of the current design. At most 40 questions.
//! - **The debrief** reads the judged submission the user made (hidden tests by name and verdict
//!   only) and may link only to Guide entries, lessons and problems that exist. It never changes
//!   the judge's score; the two are shown side by side.

use super::*;
use ka_review::contract::{DebriefOut, InterviewTurnOut, Phase};
use ka_review::payload::{InterviewState, LinkCatalogue};

/// The longest answer a user may type in one interview turn.
pub const MAX_ANSWER: usize = 2000;
const MINUTE_MS: i64 = 60_000;

/// One line of the interview transcript.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterviewTurn {
    pub n: i64,
    /// The interviewer (true) or the candidate.
    pub ai: bool,
    /// The clock's phase when the turn was sent.
    pub phase: Phase,
    pub text: String,
    /// Cards the interviewer pointed at.
    pub highlight: Vec<String>,
    /// The interviewer said it has heard enough.
    pub done: bool,
    pub created_at: i64,
}

/// A pause, from and (once resumed) to, in ms since the epoch.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiPause {
    pub from: i64,
    pub to: Option<i64>,
}

/// The time a "Move on" jumped over, kept in the same list as the pauses.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
struct Jump {
    at: i64,
    skip_ms: i64,
}

/// What the `pauses` column of an interview holds.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
enum ClockEvent {
    Pause(AiPause),
    Jump(Jump),
}

/// An interview as the page shows it, with its clock worked out at `now`.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterview {
    pub id: i64,
    pub problem_id: String,
    pub provider: String,
    pub model: String,
    pub lang: String,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    /// When the clock below was worked out.
    pub now: i64,
    /// Interview time so far, pauses excluded.
    pub elapsed_ms: i64,
    pub paused: bool,
    pub pauses: Vec<AiPause>,
    /// The clock's phase.
    pub phase: Phase,
    pub phase_left_ms: i64,
    pub total_left_ms: i64,
    pub turns: Vec<AiInterviewTurn>,
    /// Questions asked, out of `max_questions`.
    pub questions: u32,
    pub max_questions: u32,
    /// The interviewer has finished, the time is up or the questions ran out: Submit is next.
    pub finished: bool,
    pub submission_id: Option<i64>,
    pub debrief: Option<DebriefOut>,
    pub input_tokens: i64,
    pub output_tokens: i64,
}

/// One interview in the History list.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiInterviewSummary {
    pub id: i64,
    pub problem_id: String,
    pub started_at: i64,
    pub ended_at: Option<i64>,
    pub questions: u32,
    pub has_debrief: bool,
}

/// The phase at `elapsed` interview time, and the time left in it.
pub fn phase_at(elapsed_ms: i64) -> (Phase, i64) {
    let mut end = 0;
    for p in Phase::ALL {
        end += i64::from(p.minutes()) * MINUTE_MS;
        if elapsed_ms < end {
            return (p, end - elapsed_ms);
        }
    }
    (Phase::WrapUp, 0)
}

/// The whole interview's length (45 minutes).
pub fn total_ms() -> i64 {
    Phase::ALL
        .iter()
        .map(|p| i64::from(p.minutes()) * MINUTE_MS)
        .sum()
}

fn events_of(row: &ka_store::AiInterviewRow) -> Vec<ClockEvent> {
    serde_json::from_str(&row.pauses).unwrap_or_default()
}
fn pauses_of(row: &ka_store::AiInterviewRow) -> Vec<AiPause> {
    events_of(row)
        .into_iter()
        .filter_map(|e| match e {
            ClockEvent::Pause(p) => Some(p),
            ClockEvent::Jump(_) => None,
        })
        .collect()
}
fn jumped_ms(row: &ka_store::AiInterviewRow) -> i64 {
    events_of(row)
        .iter()
        .map(|e| match e {
            ClockEvent::Jump(j) => j.skip_ms.max(0),
            ClockEvent::Pause(_) => 0,
        })
        .sum()
}
/// The column again, with these pauses in place of the old ones.
fn events_json(row: &ka_store::AiInterviewRow, pauses: &[AiPause]) -> Result<String> {
    let jumps = events_of(row)
        .into_iter()
        .filter(|e| matches!(e, ClockEvent::Jump(_)));
    let all: Vec<ClockEvent> = pauses
        .iter()
        .copied()
        .map(ClockEvent::Pause)
        .chain(jumps)
        .collect();
    serde_json::to_string(&all).map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
}

/// Interview time at `now`: wall time since the start, less every pause (an open one up to now),
/// plus what "Move on" jumped over.
fn elapsed_at(row: &ka_store::AiInterviewRow, pauses: &[AiPause], now: i64) -> i64 {
    let end = row.ended_at.unwrap_or(now).min(now);
    let open = pauses
        .last()
        .filter(|p| p.to.is_none())
        .map_or(0, |p| (end - p.from).max(0));
    (end - row.started_at - row.paused_ms - open).max(0) + jumped_ms(row)
}

fn tokens(n: u64) -> i64 {
    i64::try_from(n).unwrap_or(i64::MAX)
}

impl App {
    async fn interview_row(&self, id: i64) -> Result<ka_store::AiInterviewRow> {
        self.user
            .ai_interview(id)
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no such interview"))
    }

    fn interview_view(
        row: &ka_store::AiInterviewRow,
        turns: &[ka_store::AiTurnRow],
        now: i64,
    ) -> AiInterview {
        let pauses = pauses_of(row);
        let elapsed = elapsed_at(row, &pauses, now);
        let (phase, phase_left) = phase_at(elapsed);
        let total_left = (total_ms() - elapsed).max(0);
        let mut done = false;
        let turns: Vec<AiInterviewTurn> = turns
            .iter()
            .map(|t| {
                let ai = t.role == "ai";
                let (text, phase, said_done) = if ai {
                    // Turns of before the clock led are filed under the phase the model named.
                    let filed = t.phase.as_deref().and_then(Phase::parse);
                    match serde_json::from_str::<InterviewTurnOut>(&t.text) {
                        Ok(o) => (o.say, filed.unwrap_or(o.phase), o.done),
                        Err(_) => (String::new(), Phase::WrapUp, false),
                    }
                } else {
                    let p = t
                        .phase
                        .as_deref()
                        .and_then(Phase::parse)
                        .unwrap_or(Phase::Requirements);
                    (t.text.clone(), p, false)
                };
                done |= said_done;
                AiInterviewTurn {
                    n: t.n,
                    ai,
                    phase,
                    text,
                    highlight: t
                        .highlight
                        .as_deref()
                        .and_then(|h| serde_json::from_str(h).ok())
                        .unwrap_or_default(),
                    done: said_done,
                    created_at: t.created_at,
                }
            })
            .collect();
        let questions = turns.iter().filter(|t| t.ai).count() as u32;
        let max_questions = caps::INTERVIEW_TURNS as u32;
        AiInterview {
            id: row.id,
            problem_id: row.problem_id.clone(),
            provider: row.provider.clone(),
            model: row.model.clone(),
            lang: row.lang.clone(),
            started_at: row.started_at,
            ended_at: row.ended_at,
            now,
            elapsed_ms: elapsed,
            paused: pauses.last().is_some_and(|p| p.to.is_none()) && row.ended_at.is_none(),
            pauses,
            phase,
            phase_left_ms: phase_left,
            total_left_ms: total_left,
            finished: done
                || total_left == 0
                || questions >= max_questions
                || row.ended_at.is_some(),
            turns,
            questions,
            max_questions,
            submission_id: row.submission_id,
            debrief: row
                .debrief
                .as_deref()
                .and_then(|d| serde_json::from_str(d).ok()),
            input_tokens: row.input_tokens,
            output_tokens: row.output_tokens,
        }
    }

    async fn interview_now(&self, id: i64) -> Result<AiInterview> {
        let row = self.interview_row(id).await?;
        let turns = self.user.ai_interview_turns(id).await?;
        Ok(Self::interview_view(&row, &turns, crate::now_ms()))
    }

    /// Starts an AI interview on a Set 1 or Set 2 problem. Nothing is sent yet: the first
    /// question comes with the first `ai_interview_turn`.
    pub async fn ai_interview_start(
        &self,
        problem_id: String,
        lang: String,
    ) -> Result<AiInterview> {
        if !crate::UI_LANGS.contains(&lang.as_str()) {
            return Err(invalid("unknown language"));
        }
        let problems = self.list_problems().await?;
        if !problems
            .iter()
            .any(|p| p.id == problem_id && matches!(p.set, 1 | 2))
        {
            return Err(invalid("AI interviews use Set 1 and Set 2 problems"));
        }
        // The provider must be set up (the key is checked when the first turn is sent).
        let (_, provider, model) = self.ai_provider(false).await?;
        let id = self
            .user
            .create_ai_interview(
                &problem_id,
                &provider,
                &model,
                &lang,
                Phase::Requirements.id(),
            )
            .await?;
        self.interview_now(id).await
    }

    pub async fn ai_interview(&self, id: i64) -> Result<AiInterview> {
        self.interview_now(id).await
    }

    pub async fn ai_interviews(&self) -> Result<Vec<AiInterviewSummary>> {
        let mut out = Vec::new();
        for row in self.user.ai_interviews().await? {
            let turns = self.user.ai_interview_turns(row.id).await?;
            out.push(AiInterviewSummary {
                id: row.id,
                problem_id: row.problem_id,
                started_at: row.started_at,
                ended_at: row.ended_at,
                questions: turns.iter().filter(|t| t.role == "ai").count() as u32,
                has_debrief: row.debrief.is_some(),
            });
        }
        Ok(out)
    }

    /// Pause or resume the clock. Each pause is logged for the debrief.
    pub async fn ai_interview_pause(&self, id: i64, paused: bool) -> Result<AiInterview> {
        let row = self.interview_row(id).await?;
        if row.ended_at.is_some() {
            return Err(invalid("the interview has ended"));
        }
        let mut pauses = pauses_of(&row);
        let now = crate::now_ms();
        let open = pauses.last().is_some_and(|p| p.to.is_none());
        let mut paused_ms = row.paused_ms;
        match (paused, open) {
            (true, false) => pauses.push(AiPause {
                from: now,
                to: None,
            }),
            (false, true) => {
                if let Some(p) = pauses.last_mut() {
                    p.to = Some(now);
                    paused_ms += (now - p.from).max(0);
                }
            }
            // Already in that state.
            _ => return self.interview_now(id).await,
        }
        let pauses_json = events_json(&row, &pauses)?;
        self.user
            .update_ai_interview(
                id,
                &ka_store::AiInterviewUpdate {
                    pauses: Some(&pauses_json),
                    paused_ms: Some(paused_ms),
                    ..Default::default()
                },
            )
            .await?;
        self.interview_now(id).await
    }

    /// Go on to the next phase before its time. The interview gets shorter by what was left of
    /// this one. The interviewer hears of it with the next turn: nothing is sent here.
    pub async fn ai_interview_move_on(&self, id: i64) -> Result<AiInterview> {
        let row = self.interview_row(id).await?;
        let stored = self.user.ai_interview_turns(id).await?;
        let now = crate::now_ms();
        let view = Self::interview_view(&row, &stored, now);
        if view.finished || row.submission_id.is_some() {
            return Err(invalid("the interview has finished"));
        }
        if view.paused {
            return Err(invalid("the interview is paused"));
        }
        if view.phase == Phase::WrapUp {
            return Err(invalid("this is the last phase"));
        }
        let mut events = events_of(&row);
        events.push(ClockEvent::Jump(Jump {
            at: now,
            skip_ms: view.phase_left_ms,
        }));
        let json = serde_json::to_string(&events)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        self.user
            .update_ai_interview(
                id,
                &ka_store::AiInterviewUpdate {
                    pauses: Some(&json),
                    ..Default::default()
                },
            )
            .await?;
        self.interview_now(id).await
    }

    /// The candidate's answer (empty for the opening turn) and the design on the canvas; the
    /// interviewer's next question comes back. Only the user starts this.
    pub async fn ai_interview_turn(
        &self,
        id: i64,
        answer: String,
        design: Design,
        request_id: u32,
    ) -> Result<AiInterview> {
        let row = self.interview_row(id).await?;
        let stored = self.user.ai_interview_turns(id).await?;
        let now = crate::now_ms();
        let view = Self::interview_view(&row, &stored, now);
        if view.finished || row.submission_id.is_some() {
            return Err(invalid("the interview has finished: submit the design"));
        }
        if view.paused {
            return Err(invalid("the interview is paused"));
        }
        let answer = answer.trim().to_string();
        let opening = stored.is_empty();
        if (answer.is_empty() && !opening)
            || answer.chars().count() > MAX_ANSWER
            || answer.chars().any(|c| c.is_control() && c != '\n')
        {
            return Err(invalid("the answer is empty, too long or not text"));
        }
        let req = AiRequest {
            feature: "interview".into(),
            problem_id: Some(row.problem_id.clone()),
            design,
            submission_id: None,
            sandbox_run: None,
            lang: row.lang.clone(),
        };
        let mut prepared = self.prepare(&req, Feature::InterviewTurn).await?;
        let mut thread: Vec<Turn> = stored
            .iter()
            .map(|t| Turn {
                ai: t.role == "ai",
                text: t.text.clone(),
            })
            .collect();
        if !answer.is_empty() {
            thread.push(Turn {
                ai: false,
                text: answer.clone(),
            });
        }
        // The design the model saw last, for a diff.
        let previous = stored
            .iter()
            .rev()
            .find_map(|t| t.design.as_deref())
            .and_then(|d| serde_json::from_str::<DesignView>(d).ok());
        prepared.input.thread = thread;
        prepared.input.interview = Some(InterviewState {
            phase: view.phase,
            moved: view
                .turns
                .iter()
                .rev()
                .find(|t| t.ai)
                .is_some_and(|t| t.phase != view.phase),
            phase_left_s: view.phase_left_ms / 1000,
            total_left_s: view.total_left_ms / 1000,
            turns_used: view.questions as usize,
            previous,
        });
        let (p, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&prepared.input);
        let cancel = self.begin(request_id)?;
        let result =
            run::complete_validated(p.as_ref(), &built.request, &prepared.ctx, cancel).await;
        self.end(request_id);
        let done = result.map_err(ai_error)?;
        let AiOutput::InterviewTurn(out) = &done.output else {
            return Err(ai_error(ReviewError::InvalidOutput {
                reason: "not an interview turn".into(),
            }));
        };
        // Stored as the parsed answer, so the transcript always reads back.
        let out_json = serde_json::to_string(out)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let design_json = prepared.input.design.json();
        if !answer.is_empty() {
            self.user
                .push_ai_interview_turn(id, "user", view.phase.id(), &answer, "[]", None, None)
                .await?;
        }
        let highlight = serde_json::to_string(&out.highlight).unwrap_or_else(|_| "[]".into());
        self.user
            .push_ai_interview_turn(
                id,
                "ai",
                view.phase.id(),
                &out_json,
                &highlight,
                Some(&built.design_hash),
                Some(&design_json),
            )
            .await?;
        let (i, o) = (
            tokens(done.usage.input_tokens),
            tokens(done.usage.output_tokens),
        );
        self.user
            .update_ai_interview(
                id,
                &ka_store::AiInterviewUpdate {
                    phase: Some(view.phase.id()),
                    add_input_tokens: i,
                    add_output_tokens: o,
                    ..Default::default()
                },
            )
            .await?;
        self.user.add_ai_usage(&provider, &model, i, o).await?;
        self.interview_now(id).await
    }

    /// After the judge's Submit: ends the interview on that submission and asks for the debrief.
    /// A failed debrief can be asked again; the submission stays attached.
    pub async fn ai_interview_debrief(
        &self,
        id: i64,
        submission_id: i64,
        request_id: u32,
    ) -> Result<AiInterview> {
        let row = self.interview_row(id).await?;
        if row.debrief.is_some() {
            return self.interview_now(id).await;
        }
        if row.submission_id.is_some_and(|s| s != submission_id) {
            return Err(invalid("the interview ended on another submission"));
        }
        let sub = self
            .user
            .submission(submission_id)
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no such submission"))?;
        if sub.summary.problem_id != row.problem_id {
            return Err(invalid("that submission is for another problem"));
        }
        let design: Design = serde_json::from_str(&sub.design)
            .map_err(|e| AppError::new(AppErrorCode::Store, format!("design: {e}")))?;
        if row.submission_id.is_none() {
            // Close any open pause, then end on this submission.
            let now = crate::now_ms();
            let mut pauses = pauses_of(&row);
            let mut paused_ms = row.paused_ms;
            if let Some(p) = pauses.last_mut().filter(|p| p.to.is_none()) {
                p.to = Some(now);
                paused_ms += (now - p.from).max(0);
            }
            let pauses_json = events_json(&row, &pauses)?;
            self.user
                .update_ai_interview(
                    id,
                    &ka_store::AiInterviewUpdate {
                        ended_at: Some(row.ended_at.unwrap_or(now)),
                        submission_id: Some(submission_id),
                        pauses: Some(&pauses_json),
                        paused_ms: Some(paused_ms),
                        ..Default::default()
                    },
                )
                .await?;
        }
        let row = self.interview_row(id).await?;
        let stored = self.user.ai_interview_turns(id).await?;
        let view = Self::interview_view(&row, &stored, crate::now_ms());
        let req = AiRequest {
            feature: "debrief".into(),
            problem_id: Some(row.problem_id.clone()),
            design,
            submission_id: Some(submission_id),
            sandbox_run: None,
            lang: row.lang.clone(),
        };
        let mut prepared = self.prepare(&req, Feature::Debrief).await?;
        // The transcript in words, with the pauses noted for the debrief.
        let mut thread: Vec<Turn> = view
            .turns
            .iter()
            .map(|t| Turn {
                ai: t.ai,
                text: format!("[{}] {}", t.phase.id(), t.text),
            })
            .collect();
        if !view.pauses.is_empty() {
            let total: i64 = view
                .pauses
                .iter()
                .map(|p| (p.to.unwrap_or(p.from) - p.from).max(0))
                .sum();
            thread.push(Turn {
                ai: false,
                text: format!(
                    "(The app notes: the candidate paused {} time(s), {} s in all.)",
                    view.pauses.len(),
                    total / 1000
                ),
            });
        }
        let lessons: Vec<String> = self
            .list_samples()
            .await
            .map(|v| v.into_iter().map(|s| s.id).collect())
            .unwrap_or_default();
        let problems: Vec<String> = self
            .list_problems()
            .await
            .map(|v| v.into_iter().map(|p| p.id).collect())
            .unwrap_or_default();
        let mut guide_kinds: Vec<String> = prepared.ctx.guide.keys().cloned().collect();
        guide_kinds.sort();
        prepared.input.thread = thread;
        prepared.input.links = LinkCatalogue {
            guide_kinds,
            lessons: lessons.clone(),
            problems: problems.clone(),
        };
        prepared.ctx.lessons = lessons.into_iter().collect();
        prepared.ctx.problems = problems.into_iter().collect();
        let (p, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&prepared.input);
        let cancel = self.begin(request_id)?;
        let result =
            run::complete_validated(p.as_ref(), &built.request, &prepared.ctx, cancel).await;
        self.end(request_id);
        let done = result.map_err(ai_error)?;
        let AiOutput::Debrief(debrief) = &done.output else {
            return Err(ai_error(ReviewError::InvalidOutput {
                reason: "not a debrief".into(),
            }));
        };
        let debrief_json = serde_json::to_string(debrief)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let (i, o) = (
            tokens(done.usage.input_tokens),
            tokens(done.usage.output_tokens),
        );
        self.user
            .update_ai_interview(
                id,
                &ka_store::AiInterviewUpdate {
                    debrief: Some(&debrief_json),
                    add_input_tokens: i,
                    add_output_tokens: o,
                    ..Default::default()
                },
            )
            .await?;
        self.user.add_ai_usage(&provider, &model, i, o).await?;
        self.interview_now(id).await
    }
}
