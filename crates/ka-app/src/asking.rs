//! What a reviewer would ask about a submitted design (1.1, ADR 0041): the parts it cannot
//! lose, a missing load balancer, and the problem's own questions. The measuring is
//! `ka_judge::losing`; this puts the questions in order, keeps the answers in Rust until the
//! problem is solved, and remembers what the user answered. Nothing here touches a score.

use ka_core::asks::{AskFile, AskTone, AskWords};
use ka_core::problem::ProblemDef;
use ka_core::{Design, Registry};
pub use ka_judge::losing::Strict;
use ka_judge::losing::{Loss, Losses, Ordinary, calm_test, loss_at, no_balancer, strict};
use ka_store::ReviewAnswer;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::problems::StrictState;
use crate::{App, AppError, AppErrorCode, Result};

/// The key of the question about a missing load balancer.
pub const FRONT: &str = "front";
/// The keys of measured questions (`off:<part>`) and of the problem's own (`ask:<id>`).
const OFF: &str = "off:";
const OWN: &str = "ask:";

/// A problem's question in one language. `answer`: only once the problem is solved.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AskText {
    pub ask: String,
    pub name: String,
    pub line: String,
    pub answer: Option<String>,
}

/// A few words at one of the design's parts, shown with the answer.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AskMark {
    pub part: String,
    pub tone: AskTone,
    pub en: String,
    pub es: String,
    pub pt: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "about", rename_all = "snake_case")]
pub enum AskAbout {
    /// The design has this part once and does not survive losing it. `loss`: what was
    /// measured, only once the problem is solved.
    SwitchedOff { part: String, loss: Option<Loss> },
    /// Clients reach several servers, and nothing in the design chooses one.
    NoBalancer { servers: Vec<String>, copies: u32 },
    /// A question of the problem.
    Problem {
        en: AskText,
        es: AskText,
        pt: AskText,
        /// Empty until the problem is solved: they give the answer away.
        marks: Vec<AskMark>,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AskItem {
    /// What an answer is remembered under.
    pub key: String,
    pub about: AskAbout,
    pub answer: Option<ReviewAnswer>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AskList {
    /// The problem is solved: numbers and answers are here.
    pub solved: bool,
    /// The parts were switched off already; otherwise those questions are still to come.
    pub measured: bool,
    /// When a part goes away in these runs, in seconds.
    pub at_s: f64,
    pub items: Vec<AskItem>,
}

/// Which loss a replay plays: the problem's calm test, without a part (or without one of its
/// copies), or just the calm test.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LossReplay {
    pub problem_id: String,
    pub part: Option<String>,
}

/// What the simulator reads of a design, as a fingerprint: moving, renaming or noting changes
/// nothing, in whatever order the cards were made.
pub fn fingerprint(d: &Design) -> String {
    let mut nodes: Vec<_> = d
        .nodes
        .iter()
        .map(|n| (&n.id, n.kind, n.flavour, &n.props, &n.group_id))
        .collect();
    nodes.sort_by_key(|n| n.0);
    let mut edges: Vec<_> = d
        .edges
        .iter()
        .map(|e| (&e.from, &e.to, format!("{:?}", e.protocol)))
        .collect();
    edges.sort_unstable();
    let mut groups: Vec<_> = d
        .groups
        .iter()
        .map(|g| (&g.id, g.kind, &g.parent_id, &g.scaling))
        .collect();
    groups.sort_by_key(|g| g.0);
    let text = serde_json::to_string(&(nodes, edges, groups)).unwrap_or_default();
    Sha256::digest(text.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// A verdict of this session, by problem and design.
pub(crate) struct Judged {
    problem_id: String,
    design: String,
    ordinary: Ordinary,
}

fn text(w: &AskWords, solved: bool) -> AskText {
    AskText {
        ask: w.ask.clone(),
        name: w.name.clone(),
        line: w.line.clone(),
        answer: solved.then(|| w.answer.clone()),
    }
}

/// The questions, in the order they are asked: the missing balancer and the worst loss first,
/// two of those before the problem's first own question (so three questions are never all of one
/// sort), then the others the same way.
fn compose(
    def: &ProblemDef,
    design: &Design,
    registry: &Registry,
    own: Option<&AskFile>,
    losses: &[Loss],
    solved: bool,
) -> Vec<(String, AskAbout)> {
    let mut about_design = Vec::new();
    if let Some(n) = no_balancer(design, registry, def) {
        about_design.push((
            FRONT.to_owned(),
            AskAbout::NoBalancer {
                servers: n.servers,
                copies: n.copies,
            },
        ));
    }
    about_design.extend(losses.iter().map(|l| {
        (
            format!("{OFF}{}", l.part),
            AskAbout::SwitchedOff {
                part: l.part.clone(),
                loss: solved.then(|| l.clone()),
            },
        )
    }));
    let own = own.map_or(&[][..], |f| &f.questions).iter().map(|q| {
        let marks = if solved {
            q.labels
                .iter()
                .filter_map(|l| {
                    let n = design.nodes.iter().find(|n| {
                        l.kind.is_some_and(|k| n.kind == k) || l.id.as_ref() == Some(&n.id)
                    })?;
                    Some(AskMark {
                        part: n.id.clone(),
                        tone: l.tone,
                        en: l.en.clone(),
                        es: l.es.clone(),
                        pt: l.pt.clone(),
                    })
                })
                .collect()
        } else {
            Vec::new()
        };
        (
            format!("{OWN}{}", q.id),
            AskAbout::Problem {
                en: text(&q.en, solved),
                es: text(&q.es, solved),
                pt: text(&q.pt, solved),
                marks,
            },
        )
    });
    let (mut a, mut b) = (about_design.into_iter(), own);
    let mut out = Vec::new();
    loop {
        let before = out.len();
        out.extend(a.by_ref().take(2));
        out.extend(b.by_ref().take(1));
        if out.len() == before {
            return out;
        }
    }
}

/// Is there a question to ask at all? A drill ("find the flaw", an outage replay, a story
/// chapter) hides its own fault: asking about it would tell.
pub(crate) fn may_ask(id: &str) -> bool {
    !["flaw--", "outage--", "story--", "growth--"]
        .iter()
        .any(|p| id.starts_with(p))
}

impl App {
    /// Strict mode by problem, only where it is offered: a design is known that passes it.
    pub(crate) async fn strict_states(
        &self,
    ) -> Result<std::collections::HashMap<String, StrictState>> {
        let done = self.user.strict_results().await.map_err(AppError::from)?;
        let mut offered: Vec<String> = match &self.content {
            Some(c) => c
                .docs("strict")
                .await
                .map_err(AppError::from)?
                .into_iter()
                .map(|d| d.id)
                .collect(),
            None => Vec::new(),
        };
        offered.extend(self.pack_doc_ids("strict").await?);
        Ok(offered
            .into_iter()
            .map(|id| {
                let r = done.iter().find(|r| r.problem_id == id);
                let state = StrictState {
                    passed: r.is_some_and(|r| r.passed_at.is_some()),
                    attempts: r.map_or(0, |r| r.attempts),
                };
                (id, state)
            })
            .collect())
    }

    /// Strict mode: every part lost once, each in its own run, and the ordinary tests. It
    /// opens once the problem is solved, and remembers only that it was passed and how often
    /// it was tried. `None`: `stop` ended it, or the design can't run here.
    pub async fn strict_run(
        &self,
        design: Design,
        problem_id: &str,
        stop: impl Fn() -> bool + Send + Sync + 'static,
    ) -> Result<Option<Strict>> {
        let def = self.problem_def(problem_id).await?;
        let offered = self.strict_states().await?.contains_key(problem_id);
        if !offered || !self.is_solved(problem_id).await? {
            return Err(AppError::new(
                AppErrorCode::ReviewLocked,
                format!("strict mode of {problem_id}"),
            ));
        }
        let print = fingerprint(&design);
        let known = self
            .last_judged
            .lock()
            .expect("not poisoned")
            .as_ref()
            .filter(|j| j.problem_id == problem_id && j.design == print)
            .map(|j| j.ordinary);
        let registry = self.registry().clone();
        let done =
            tokio::task::spawn_blocking(move || strict(&def, &design, &registry, known, &stop))
                .await
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let Ok(Some(s)) = done else {
            return Ok(None);
        };
        self.user
            .record_strict(problem_id, s.passed)
            .await
            .map_err(AppError::from)?;
        Ok(Some(s))
    }

    pub(crate) fn remember_judged(&self, design: &Design, j: &ka_judge::Judgement) {
        *self.last_judged.lock().expect("not poisoned") = Some(Judged {
            problem_id: j.problem_id.clone(),
            design: fingerprint(design),
            ordinary: Ordinary::of(j),
        });
    }

    pub(crate) async fn is_solved(&self, id: &str) -> Result<bool> {
        Ok(self
            .user
            .problem_statuses()
            .await
            .map_err(AppError::from)?
            .iter()
            .any(|s| s.problem_id == id && s.status == "solved"))
    }

    /// The problem's own questions, with their answers (they stay in Rust until it's solved).
    /// A twist has none: its base problem's answers quote the base problem's numbers.
    async fn problem_asks(&self, id: &str) -> Result<Option<AskFile>> {
        let doc = match self.pack_doc("asks", id).await? {
            Some(d) => Some(d),
            None => match &self.content {
                Some(c) => c.doc("asks", id).await.map_err(AppError::from)?,
                None => None,
            },
        };
        doc.map(|d| {
            serde_json::from_str(&d.json)
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
        })
        .transpose()
    }

    /// The questions about `design` on a problem. With `measure`, its parts are switched off one
    /// by one first, which takes seconds; without, those questions are left for later. `None`:
    /// nothing is asked here, or `stop` ended it.
    pub async fn asks(
        &self,
        design: Design,
        problem_id: &str,
        measure: bool,
        stop: impl Fn() -> bool + Send + Sync + 'static,
    ) -> Result<Option<AskList>> {
        if !may_ask(problem_id) || !self.validate(&design).is_empty() {
            return Ok(None);
        }
        let def = self.problem_def(problem_id).await?;
        let own = self.problem_asks(problem_id).await?;
        let solved = self.is_solved(problem_id).await?;
        let print = fingerprint(&design);
        let at_s = calm_test(&def).map_or(0.0, loss_at);
        let registry = self.registry().clone();
        let items = tokio::task::spawn_blocking(move || {
            let losses = if measure {
                match Losses::new(&def, &design, &registry, &stop) {
                    Err(_) => return None,
                    Ok(None) => Vec::new(),
                    Ok(Some(l)) => l.alone(&stop).ok()?,
                }
            } else {
                Vec::new()
            };
            Some(compose(
                &def,
                &design,
                &registry,
                own.as_ref(),
                &losses,
                solved,
            ))
        })
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let Some(items) = items else {
            return Ok(None);
        };
        let answers = if solved {
            self.user
                .review_answers(problem_id, &print)
                .await
                .map_err(AppError::from)?
        } else {
            Vec::new()
        };
        Ok(Some(AskList {
            solved,
            measured: measure,
            at_s,
            items: items
                .into_iter()
                .map(|(key, about)| AskItem {
                    answer: answers.iter().find(|a| a.question == key).map(|a| a.answer),
                    key,
                    about,
                })
                .collect(),
        }))
    }

    /// Remember an answer (`None`: the question is open again). Only for a solved problem: before
    /// that there is nothing to answer.
    pub async fn answer_ask(
        &self,
        design: &Design,
        problem_id: &str,
        key: &str,
        answer: Option<ReviewAnswer>,
    ) -> Result<()> {
        use ReviewAnswer as A;
        self.problem_def(problem_id).await?;
        if !self.is_solved(problem_id).await? {
            return Err(AppError::new(
                AppErrorCode::ReviewLocked,
                format!("questions of {problem_id}"),
            ));
        }
        let own = key.starts_with(OWN);
        let known = match key.strip_prefix(OFF) {
            Some(part) => design.nodes.iter().any(|n| n.id == part),
            None => {
                key == FRONT
                    || match (own, self.problem_asks(problem_id).await?) {
                        (true, Some(f)) => {
                            f.questions.iter().any(|q| format!("{OWN}{}", q.id) == key)
                        }
                        _ => false,
                    }
            }
        };
        let fits = match answer {
            None => true,
            Some(A::Read) => own,
            Some(A::Forgot) => key == FRONT,
            Some(A::Add | A::Hosting | A::Risk) => !own,
        };
        if !known || !fits {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                format!("{answer:?} to {key:?}"),
            ));
        }
        let print = if own {
            String::new()
        } else {
            fingerprint(design)
        };
        self.user
            .set_review_answer(problem_id, &print, key, answer)
            .await
            .map_err(AppError::from)
    }
}

#[cfg(test)]
#[path = "asking_tests.rs"]
mod tests;
