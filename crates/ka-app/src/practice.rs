//! Practice content from `content.db` (M5): the numbers cheat sheet, and from later steps
//! estimation drills, Find-the-flaw drills and learning paths.

use ka_core::estimate::{Drill, DrillSet, EstimateCheck};
use ka_core::flaw::{FlawDoc, FlawSummary, Said, flaw_problem_id};
use ka_core::numbers::NumberFigure;
use ka_core::paths::{PathDef, PathItem, PathItemKind, PathView, parse_item};
use ka_core::quiz::{QuizItem, QuizQuestion, QuizResult, question_id, split_question_id};
use ka_core::review::{Card, Day, Outcome};
use ka_store::{EstimateStatus, LearnKind};
use serde::Serialize;

use crate::{App, AppError, AppErrorCode, Result};

/// N2: one numbers flashcard in today's deck.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NumberCard {
    /// The question (`number:<figure>:1`), without its answer.
    pub item: QuizItem,
    pub figure: String,
    /// Due for review (missed before), not new.
    pub due: bool,
    /// The estimation drills that use this figure.
    pub drills: Vec<DrillLink>,
}

/// N2: an estimation drill, by problem and drill id.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DrillLink {
    pub problem_id: String,
    pub drill_id: String,
}

pub(crate) fn bad_content(e: impl std::fmt::Display) -> AppError {
    AppError::new(AppErrorCode::Internal, format!("content.db: {e}"))
}

/// 1.1: a drill's "Which one?" before anything is picked.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct FlawWhich {
    pub title: Said,
    pub headline: Said,
    pub story: Said,
    pub tip: Said,
    pub design: ka_core::Design,
    pub parts: Vec<FlawPick>,
    /// With everything running: the share that fails, and the busiest part, 0..=1.
    pub calm_failed: f64,
    pub busiest: f64,
    pub cost: f64,
    /// When a part is switched off, in seconds.
    pub at_s: f64,
}

/// A row of the list: a card, twins, or a zone.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct FlawPick {
    pub ids: Vec<String>,
    pub name: Said,
}

/// What happened without the part.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct FlawOff {
    /// The share of the requests that failed, 0..=1.
    pub failed: f64,
    pub seen: Said,
    pub say: Said,
    /// It is the one; then `mend` is there too.
    pub found: bool,
    pub mend: Option<FlawMend>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct FlawMend {
    pub label: Said,
    pub seen: Said,
    pub design: ka_core::Design,
    /// The same part switched off again, in the repaired design.
    pub failed: f64,
    pub cost: f64,
}

impl App {
    /// The numbers cheat sheet, in sheet order (empty if the content has none).
    pub async fn numbers(&self) -> Result<Vec<NumberFigure>> {
        match self
            .content()?
            .doc("numbers", "sheet")
            .await
            .map_err(AppError::from)?
        {
            Some(row) => serde_json::from_str(&row.json).map_err(bad_content),
            None => Ok(Vec::new()),
        }
    }

    /// KataBox Learn topics and problems related to an Arch page (`guide:<kind>`,
    /// `pattern:<id>`, `problem:<id>`), titles only (M6.7). Empty when there are none.
    /// I5: the `katabox://` URL of one of a page's links. Only a link the page itself lists
    /// can be opened, so the URL always comes from the content's snapshot.
    pub async fn katabox_url(
        &self,
        target: &str,
        kind: ka_core::crosslinks::KataboxKind,
        id: &str,
    ) -> Result<String> {
        self.katabox_links(target)
            .await?
            .into_iter()
            .find(|l| l.kind == kind && l.id == id)
            .and_then(|l| l.url())
            .ok_or_else(|| {
                AppError::new(
                    AppErrorCode::InvalidInput,
                    format!("{target} has no KataBox link {id}"),
                )
            })
    }

    pub async fn katabox_links(
        &self,
        target: &str,
    ) -> Result<Vec<ka_core::crosslinks::KataboxLink>> {
        // A lesson, a task or a system carries its own.
        if let Some((kind, id)) = target.split_once(':') {
            match kind {
                "lesson" => return Ok(self.lesson(id).await?.links.katabox),
                "task" => return Ok(self.lesson_task(id).await?.links.katabox),
                "blueprint" => return Ok(self.blueprint(id).await?.links.katabox),
                _ => {}
            }
        }
        match self
            .content()?
            .doc("crosslinks", target)
            .await
            .map_err(AppError::from)?
        {
            Some(row) => serde_json::from_str(&row.json).map_err(bad_content),
            None => Ok(Vec::new()),
        }
    }
    async fn drill_sets(&self) -> Result<Vec<DrillSet>> {
        let rows = self
            .content()?
            .docs("estimation")
            .await
            .map_err(AppError::from)?;
        rows.iter()
            .map(|r| serde_json::from_str::<DrillSet>(&r.json).map_err(bad_content))
            .collect()
    }

    /// Estimation drills (every problem's, or one problem's), without their answers: the
    /// answer and the worked solution only come back from [`App::check_estimate`].
    pub async fn drills(&self, problem_id: Option<&str>) -> Result<Vec<Drill>> {
        Ok(self
            .drill_sets()
            .await?
            .into_iter()
            .filter(|s| problem_id.is_none_or(|p| p == s.problem_id))
            .flat_map(|s| {
                let pid = s.problem_id.clone();
                s.drills.into_iter().map(move |d| Drill {
                    problem_id: pid.clone(),
                    id: d.id,
                    kind: d.kind,
                    prompt: d.prompt,
                    prompt_es: d.prompt_es,
                    inputs: d.inputs,
                    unit: d.unit,
                })
            })
            .collect())
    }

    /// Judge an answer against the drill's band, record it, and reveal the worked solution.
    pub async fn check_estimate(
        &self,
        problem_id: &str,
        drill_id: &str,
        given: f64,
    ) -> Result<EstimateCheck> {
        if !given.is_finite() {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                "the answer must be a number",
            ));
        }
        let sets = self.drill_sets().await?;
        let found = sets
            .iter()
            .find(|s| s.problem_id == problem_id)
            .and_then(|s| {
                s.drills
                    .iter()
                    .zip(&s.answers)
                    .find(|(d, _)| d.id == drill_id)
            });
        let Some((d, &answer)) = found else {
            return Err(AppError::new(
                AppErrorCode::NotFound,
                format!("no drill {problem_id}/{drill_id}"),
            ));
        };
        let closeness = ka_core::estimate::judge(answer, given, d.tolerance);
        let ok = closeness == ka_core::estimate::Closeness::Close;
        self.user
            .record_estimate(problem_id, drill_id, given, ok)
            .await
            .map_err(AppError::from)?;
        Ok(EstimateCheck {
            ok,
            closeness,
            answer,
            solution: d.solution.clone(),
            solution_es: d.solution_es.clone(),
            inputs: d.inputs.clone(),
        })
    }

    /// The drills answered so far.
    pub async fn estimate_statuses(&self) -> Result<Vec<EstimateStatus>> {
        self.user.estimate_statuses().await.map_err(AppError::from)
    }

    async fn flaw_doc(&self, id: &str) -> Result<FlawDoc> {
        let row = self
            .content()?
            .doc("flaw", id)
            .await
            .map_err(AppError::from)?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("flaw {id}")))?;
        serde_json::from_str(&row.json).map_err(bad_content)
    }

    /// A drill as a problem row: its story and symptom as the statement, the explanation as
    /// the editorial and the fix as the reference (both only shown once solved, as for any
    /// problem).
    pub(crate) async fn flaw_row(&self, id: &str) -> Result<ka_store::ProblemRow> {
        let doc = self.flaw_doc(id).await?;
        let d = &doc.def;
        let problem = d.problem();
        let statement = |story: &str, symptom: &str, h1: &str, h2: &str| {
            format!("## {h1}\n\n{story}\n\n## {h2}\n\n{symptom}\n")
        };
        // The drills made before 1.1 have no Portuguese texts.
        let statement_pt = if d.story_pt.is_empty() {
            String::new()
        } else {
            statement(&d.story_pt, &d.symptom_pt, "O sistema", "O que falha")
        };
        Ok(ka_store::ProblemRow {
            id: flaw_problem_id(&d.id),
            number: i64::from(d.number),
            set: 0,
            difficulty: "medium".into(),
            title_en: d.title.clone(),
            title_es: d.title_es.clone(),
            title_pt: d.title_pt.clone(),
            teaches_en: String::new(),
            teaches_es: String::new(),
            teaches_pt: Default::default(),
            tags: Vec::new(),
            nfr: serde_json::to_string(&problem.nfr).map_err(bad_content)?,
            def: serde_json::to_string(&problem).map_err(bad_content)?,
            statement_en: statement(&d.story, &d.symptom, "The system", "What goes wrong"),
            statement_es: statement(&d.story_es, &d.symptom_es, "El sistema", "Qué falla"),
            statement_pt,
            hints_en: doc.hints_en.clone(),
            hints_es: doc.hints_es.clone(),
            hints_pt: doc.hints_pt.clone(),
            editorial_en: d.explanation.clone(),
            editorial_es: d.explanation_es.clone(),
            editorial_pt: d.explanation_pt.clone(),
            reference: doc.fixed.clone(),
            ref_cost: doc.ref_cost,
            ref_p95_ms: doc.ref_p95_ms,
            track: "core".into(),
            challenge_ratio: None,
        })
    }

    /// A page's quiz questions with their answers (stays in Rust). `page` is
    /// `guide:<kind>`, `pattern:<id>`, `sample:<id>`, `lesson:<id>` or `check:<id>` (a quick
    /// check).
    async fn quiz_questions(&self, page: &str) -> Result<Vec<QuizQuestion>> {
        let not_found = || AppError::new(AppErrorCode::NotFound, format!("quiz {page}"));
        let content = self.content()?;
        match page.split_once(':') {
            Some(("guide", kind)) => {
                let row = content
                    .guide_entry(kind)
                    .await
                    .map_err(AppError::from)?
                    .ok_or_else(not_found)?;
                let e: ka_core::guide::GuideEntry =
                    serde_json::from_str(&row.entry).map_err(bad_content)?;
                Ok(e.quiz)
            }
            Some(("pattern", id)) => {
                let row = content
                    .patterns()
                    .await
                    .map_err(AppError::from)?
                    .into_iter()
                    .find(|r| r.id == id)
                    .ok_or_else(not_found)?;
                let e: ka_core::pattern::PatternEntry =
                    serde_json::from_str(&row.entry).map_err(bad_content)?;
                Ok(e.quiz)
            }
            // N2: a numbers flashcard, one question made from the cheat-sheet figure.
            Some(("number", id)) => {
                let fig = self
                    .numbers()
                    .await?
                    .into_iter()
                    .find(|f| f.id == id)
                    .ok_or_else(not_found)?;
                Ok(vec![ka_core::numbers::number_card(&fig)])
            }
            Some(("sample", id)) => {
                let row = content
                    .sample(id)
                    .await
                    .map_err(AppError::from)?
                    .ok_or_else(not_found)?;
                let def: ka_core::story::SampleDef =
                    serde_json::from_str(&row.def).map_err(bad_content)?;
                Ok(def.quiz)
            }
            Some(("lesson", id)) => self.lesson_questions(LearnKind::Lesson, id).await,
            Some(("check", id)) => self.lesson_questions(LearnKind::Task, id).await,
            _ => Err(not_found()),
        }
    }

    fn quiz_item(page: &str, n: usize, q: &QuizQuestion) -> QuizItem {
        QuizItem {
            id: question_id(page, n),
            q: q.q.clone(),
            q_es: q.q_es.clone(),
            options: q.options.clone(),
            options_es: q.options_es.clone(),
            q_pt: q.q_pt.clone(),
            options_pt: q.options_pt.clone(),
        }
    }

    /// A page's questions, without their answers.
    pub async fn quiz(&self, page: &str) -> Result<Vec<QuizItem>> {
        Ok(self
            .quiz_questions(page)
            .await?
            .iter()
            .enumerate()
            .map(|(i, q)| Self::quiz_item(page, i + 1, q))
            .collect())
    }

    /// Judge an answer (`choice` is the option's index), record it, and move the question
    /// through the review queue (ADR 0010). `today` is the user's local date. Once all of a
    /// page's questions have been answered, the page's quiz counts as done (`quiz` read).
    pub async fn answer_quiz(&self, id: &str, choice: u32, today: &str) -> Result<QuizResult> {
        let bad = |m: String| AppError::new(AppErrorCode::InvalidInput, m);
        let day = Day::parse(today).ok_or_else(|| bad(format!("bad local day {today:?}")))?;
        let (page, n) = split_question_id(id).ok_or_else(|| bad(format!("bad question {id:?}")))?;
        let questions = self.quiz_questions(page).await?;
        let q = questions
            .get(n - 1)
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("question {id}")))?;
        let correct = choice == q.answer;
        self.user
            .record_quiz_attempt(id, correct, today)
            .await
            .map_err(AppError::from)?;
        let card = self
            .user
            .review_card(id)
            .await
            .map_err(AppError::from)?
            .and_then(|r| {
                Some(Card {
                    step: u8::try_from(r.step).ok()?,
                    lapses: u32::try_from(r.lapses).ok()?,
                    due: Day::parse(&r.due_on)?,
                    last: Day::parse(&r.last_on)?,
                })
            });
        let next = match ka_core::review::answer(card.as_ref(), correct, day) {
            Outcome::None => None,
            Outcome::Card(c) => Some(c),
        };
        let row = next.as_ref().map(|c| ka_store::ReviewCardRow {
            question_id: id.to_owned(),
            step: i64::from(c.step),
            lapses: i64::from(c.lapses),
            due_on: c.due.iso(),
            last_on: c.last.iso(),
        });
        self.user
            .put_review_card(id, row.as_ref())
            .await
            .map_err(AppError::from)?;
        let answered = self
            .user
            .answered_questions()
            .await
            .map_err(AppError::from)?;
        if (1..=questions.len()).all(|k| answered.contains(&question_id(page, k))) {
            self.user
                .set_read("quiz", page, true)
                .await
                .map_err(AppError::from)?;
        }
        Ok(QuizResult {
            correct,
            answer: q.answer,
            why: q.why.clone(),
            why_es: q.why_es.clone(),
            why_pt: q.why_pt.clone(),
            due_on: next.map(|c| c.due.iso()),
        })
    }

    /// N2: today's numbers flashcards, at most `size`: the number cards due for review first
    /// (review order), then figures never answered, in an order that changes once a day
    /// (a hash of the date and the figure; no randomness). Each card links to the estimation
    /// drills that use its figure.
    pub async fn numbers_deck(&self, today: &str, size: usize) -> Result<Vec<NumberCard>> {
        let figures = self.numbers().await?;
        let due: Vec<String> = self
            .reviews_due(today, usize::MAX)
            .await?
            .into_iter()
            .filter_map(|q| {
                split_question_id(&q.id)
                    .and_then(|(page, _)| page.strip_prefix("number:").map(str::to_owned))
            })
            .collect();
        let answered = self
            .user
            .answered_questions()
            .await
            .map_err(AppError::from)?;
        let fnv = |s: &str| {
            s.bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| {
                (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
            })
        };
        let mut fresh: Vec<&ka_core::numbers::NumberFigure> = figures
            .iter()
            .filter(|f| {
                !due.contains(&f.id)
                    && !answered.contains(&question_id(&format!("number:{}", f.id), 1))
            })
            .collect();
        fresh.sort_by_key(|f| (fnv(&format!("{today}/{}", f.id)), f.id.clone()));
        let picked: Vec<&ka_core::numbers::NumberFigure> = due
            .iter()
            .filter_map(|id| figures.iter().find(|f| &f.id == id))
            .chain(fresh)
            .take(size)
            .collect();
        let sets = self.drill_sets().await?;
        Ok(picked
            .into_iter()
            .map(|f| {
                let page = format!("number:{}", f.id);
                NumberCard {
                    item: Self::quiz_item(&page, 1, &ka_core::numbers::number_card(f)),
                    figure: f.id.clone(),
                    due: due.contains(&f.id),
                    drills: sets
                        .iter()
                        .flat_map(|s| {
                            s.drills
                                .iter()
                                .filter(|d| d.figures.contains(&f.id))
                                .map(|d| DrillLink {
                                    problem_id: s.problem_id.clone(),
                                    drill_id: d.id.clone(),
                                })
                        })
                        .collect(),
                }
            })
            .collect())
    }

    /// The questions due for review on `today`, in review order, at most `limit`.
    pub async fn reviews_due(&self, today: &str, limit: usize) -> Result<Vec<QuizItem>> {
        let day = Day::parse(today).ok_or_else(|| {
            AppError::new(
                AppErrorCode::InvalidInput,
                format!("bad local day {today:?}"),
            )
        })?;
        let mut due: Vec<(String, Card, ())> = self
            .user
            .review_cards()
            .await
            .map_err(AppError::from)?
            .into_iter()
            .filter_map(|r| {
                let card = Card {
                    step: u8::try_from(r.step).ok()?,
                    lapses: u32::try_from(r.lapses).ok()?,
                    due: Day::parse(&r.due_on)?,
                    last: Day::parse(&r.last_on)?,
                };
                (card.due <= day).then_some((r.question_id, card, ()))
            })
            .collect();
        ka_core::review::order(&mut due);
        let mut out = Vec::new();
        for (id, _, ()) in due.into_iter().take(limit) {
            let Some((page, n)) = split_question_id(&id) else {
                continue;
            };
            // Content may have changed since the card was made: skip what's gone.
            if let Ok(qs) = self.quiz_questions(page).await
                && let Some(q) = qs.get(n - 1)
            {
                out.push(Self::quiz_item(page, n, q));
            }
        }
        Ok(out)
    }

    /// Record that a lesson (sample) was played to its last step (a learning-path item, and
    /// lesson progress). Unknown ids are refused.
    pub async fn set_sample_played(&self, id: &str) -> Result<()> {
        if self
            .content()?
            .sample(id)
            .await
            .map_err(AppError::from)?
            .is_none()
        {
            return Err(AppError::new(
                AppErrorCode::NotFound,
                format!("sample {id}"),
            ));
        }
        self.user
            .touch_read("sample", id)
            .await
            .map_err(AppError::from)
    }

    /// The lessons (samples) played to their last step, sorted (U4, U5: Home's pick and the
    /// Samples page's watched marks).
    pub async fn watched_samples(&self) -> Result<Vec<String>> {
        self.user.reads("sample").await.map_err(AppError::from)
    }

    /// Record that a concept card was played to its end (a learning-path item).
    pub async fn set_concept_played(&self, kind: ka_core::ComponentKind) -> Result<()> {
        self.user
            .set_read("concept", kind.id(), true)
            .await
            .map_err(AppError::from)
    }

    /// The learning paths in order, each item marked done from what the user has already
    /// done: Guide entries, patterns and concept cards read or played; problems and flaw
    /// drills solved; a problem's estimation drills all answered within their band.
    pub async fn paths(&self) -> Result<Vec<PathView>> {
        let rows = self.content()?.docs("path").await.map_err(AppError::from)?;
        let mut defs = rows
            .iter()
            .map(|r| serde_json::from_str::<PathDef>(&r.json).map_err(bad_content))
            .collect::<Result<Vec<_>>>()?;
        defs.sort_by_key(|p| p.number);
        let read =
            |kind: &'static str| async move { self.user.reads(kind).await.map_err(AppError::from) };
        let guides = read("guide").await?;
        let patterns_read = read("pattern").await?;
        let concepts = read("concept").await?;
        let samples_played = read("sample").await?;
        let samples = self.content()?.samples().await.map_err(AppError::from)?;
        let sample_title = |id: &str| {
            samples
                .iter()
                .find(|s| s.id == id)
                .and_then(|s| serde_json::from_str::<ka_core::story::SampleDef>(&s.def).ok())
                .map(|d| (d.title, d.title_es))
        };
        let quizzes = read("quiz").await?;
        let statuses = self.user.problem_statuses().await.map_err(AppError::from)?;
        let solved = |pid: &str| {
            statuses
                .iter()
                .any(|s| s.problem_id == pid && s.status == "solved")
        };
        let estimates = self.estimate_statuses().await?;
        let sets = self.drill_sets().await?;
        let problems = self.content()?.problems().await.map_err(AppError::from)?;
        let patterns = self.list_patterns().await?;
        let flaws = self.list_flaws().await?;
        let outages = self.list_outages().await?;
        let problem_title = |id: &str| {
            problems
                .iter()
                .find(|p| p.id == id)
                .map(|p| (p.title_en.clone(), p.title_es.clone()))
        };
        Ok(defs
            .into_iter()
            .map(|d| {
                let items = d
                    .items
                    .iter()
                    .filter_map(|item| {
                        let (kind, target) = parse_item(item)?;
                        let (title, done) = match kind {
                            PathItemKind::Guide => (None, guides.iter().any(|g| g == target)),
                            PathItemKind::Concept => (None, concepts.iter().any(|c| c == target)),
                            PathItemKind::Sample => (
                                sample_title(target),
                                samples_played.iter().any(|s| s == target),
                            ),
                            PathItemKind::Pattern => (
                                patterns
                                    .iter()
                                    .find(|p| p.id == target)
                                    .map(|p| (p.title.clone(), p.title_es.clone())),
                                patterns_read.iter().any(|p| p == target),
                            ),
                            PathItemKind::Problem => (problem_title(target), solved(target)),
                            PathItemKind::Estimate => {
                                let all = sets
                                    .iter()
                                    .find(|s| s.problem_id == target)
                                    .map(|s| {
                                        s.drills.iter().map(|x| x.id.clone()).collect::<Vec<_>>()
                                    })
                                    .unwrap_or_default();
                                let done = !all.is_empty()
                                    && all.iter().all(|id| {
                                        estimates.iter().any(|e| {
                                            e.problem_id == target && &e.drill_id == id && e.done
                                        })
                                    });
                                (problem_title(target), done)
                            }
                            PathItemKind::Flaw => (
                                flaws
                                    .iter()
                                    .find(|f| f.id == target)
                                    .map(|f| (f.title.clone(), f.title_es.clone())),
                                solved(&flaw_problem_id(target)),
                            ),
                            PathItemKind::Replay => (
                                outages
                                    .iter()
                                    .find(|o| o.id == target)
                                    .map(|o| (o.title.clone(), o.title_es.clone())),
                                solved(&ka_core::outage::outage_problem_id(target)),
                            ),
                            PathItemKind::Quiz => (
                                // A pattern quiz is named after its pattern; a Guide quiz by
                                // the UI, from the component kind.
                                target.strip_prefix("pattern:").and_then(|id| {
                                    patterns
                                        .iter()
                                        .find(|p| p.id == id)
                                        .map(|p| (p.title.clone(), p.title_es.clone()))
                                }),
                                quizzes.iter().any(|q| q == target),
                            ),
                        };
                        Some(PathItem {
                            kind,
                            target: target.to_owned(),
                            title: title.as_ref().map(|t| t.0.clone()),
                            title_es: title.map(|t| t.1),
                            done,
                        })
                    })
                    .collect();
                PathView {
                    id: d.id,
                    number: d.number,
                    title: d.title,
                    title_es: d.title_es,
                    blurb: d.blurb,
                    blurb_es: d.blurb_es,
                    items,
                }
            })
            .collect())
    }

    /// A drill's broken design: where the user starts.
    pub(crate) async fn flaw_broken(&self, id: &str) -> Result<ka_core::Design> {
        let doc = self.flaw_doc(id).await?;
        let mut d = crate::kbarch::parse(doc.broken.as_bytes(), &self.registry)
            .map_err(|e| bad_content(e.message))?;
        d.problem_id = Some(flaw_problem_id(id));
        Ok(d)
    }

    /// 1.1: a drill's "Which one?" (ADR 0041): its story, the design, and what can be picked.
    /// Which part it is stays here until it is picked.
    pub async fn flaw_which(&self, id: &str) -> Result<FlawWhich> {
        let mut doc = self.flaw_doc(id).await?;
        let design = self.flaw_broken(id).await?;
        let (Some(w), Some(m)) = (doc.def.which.take(), doc.which) else {
            return Err(AppError::new(
                AppErrorCode::NotFound,
                format!("flaw {id} has no parts to pick"),
            ));
        };
        let d = doc.def;
        Ok(FlawWhich {
            title: Said {
                en: d.title,
                es: d.title_es,
                pt: d.title_pt,
            },
            headline: w.headline,
            story: Said {
                en: d.story,
                es: d.story_es,
                pt: d.story_pt,
            },
            tip: w.tip,
            design,
            parts: w
                .parts
                .into_iter()
                .map(|p| FlawPick {
                    ids: p.ids,
                    name: p.name,
                })
                .collect(),
            calm_failed: m.calm_failed,
            busiest: m.busiest,
            cost: m.cost,
            at_s: m.at_s,
        })
    }

    /// One of the parts switched off. The measuring was done when the content was built.
    pub async fn flaw_switch_off(&self, id: &str, part: &str) -> Result<FlawOff> {
        let doc = self.flaw_doc(id).await?;
        let missing = || AppError::new(AppErrorCode::NotFound, format!("{part} in flaw {id}"));
        let (w, m) = doc.def.which.zip(doc.which).ok_or_else(missing)?;
        let at = w
            .parts
            .iter()
            .position(|p| p.ids.iter().any(|i| i == part))
            .ok_or_else(missing)?;
        let p = &w.parts[at];
        let found = p.ids.contains(&w.answer);
        let mend = if found {
            let mut design = crate::kbarch::parse(doc.fixed.as_bytes(), &self.registry)
                .map_err(|e| bad_content(e.message))?;
            design.problem_id = Some(flaw_problem_id(id));
            Some(FlawMend {
                label: w.mend.clone(),
                seen: w.mended.clone(),
                design,
                failed: m.mended_failed,
                cost: m.mended_cost,
            })
        } else {
            None
        };
        Ok(FlawOff {
            failed: *m.failed.get(at).ok_or_else(missing)?,
            seen: p.seen.clone(),
            say: p.say.clone(),
            found,
            mend,
        })
    }

    /// Is this the problem of a drill that starts with "Which one?"? Switching parts off is the
    /// drill itself, so its replays are open from the start.
    pub(crate) async fn is_which(&self, problem_id: &str) -> bool {
        match problem_id.strip_prefix("flaw--") {
            Some(id) => self.flaw_doc(id).await.is_ok_and(|d| d.def.which.is_some()),
            None => false,
        }
    }

    /// The Find-the-flaw drills in order, each marked solved or not.
    pub async fn list_flaws(&self) -> Result<Vec<FlawSummary>> {
        let rows = self.content()?.docs("flaw").await.map_err(AppError::from)?;
        let statuses = self.user.problem_statuses().await.map_err(AppError::from)?;
        let mut out = rows
            .iter()
            .map(|r| {
                let doc: FlawDoc = serde_json::from_str(&r.json).map_err(bad_content)?;
                let pid = flaw_problem_id(&doc.def.id);
                Ok(FlawSummary {
                    solved: statuses
                        .iter()
                        .any(|s| s.problem_id == pid && s.status == "solved"),
                    id: doc.def.id,
                    number: doc.def.number,
                    title: doc.def.title,
                    title_es: doc.def.title_es,
                    title_pt: crate::problems::pt(&doc.def.title_pt),
                    kinds: doc.def.kinds,
                    which: doc.def.which.is_some(),
                })
            })
            .collect::<Result<Vec<_>>>()?;
        out.sort_by_key(|f| f.number);
        Ok(out)
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;
    use ka_core::numbers::NumberGroup;

    pub(crate) async fn app_with(dir: &std::path::Path, docs: Vec<ka_store::DocRow>) -> App {
        let content = dir.join("content.db");
        ka_store::write_content(
            &content,
            &ka_store::ContentData {
                docs,
                ..Default::default()
            },
        )
        .await
        .unwrap();
        App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: Some(content),
            packs_dir: None,
        })
        .await
        .unwrap()
    }

    #[tokio::test]
    async fn the_numbers_sheet_reads_back_in_order() {
        let fig = |id: &str| NumberFigure {
            id: id.into(),
            group: NumberGroup::Network,
            label: id.into(),
            label_es: id.into(),
            value: 1.5,
            unit: "ms".into(),
            note: "n".into(),
            note_es: "n".into(),
            source: "arithmetic".into(),
        };
        let sheet = vec![fig("b"), fig("a")];
        let dir = temp_dir("numbers");
        let app = app_with(
            &dir,
            vec![ka_store::DocRow {
                kind: "numbers".into(),
                id: "sheet".into(),
                json: serde_json::to_string(&sheet).unwrap(),
            }],
        )
        .await;
        assert_eq!(app.numbers().await.unwrap(), sheet);
        let empty = app_with(&temp_dir("numbers-none"), vec![]).await;
        assert!(empty.numbers().await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn the_numbers_deck_reviews_misses_first_then_new_cards_and_links_drills() {
        // N2: cards come from the numbers sheet, are judged in Rust like any quiz, a miss
        // comes back through the review queue, and each card names the drills using it.
        use ka_core::estimate::{DrillDef, DrillKind};
        let fig = |id: &str, value: f64| NumberFigure {
            id: id.into(),
            group: NumberGroup::Time,
            label: id.into(),
            label_es: id.into(),
            value,
            unit: "count".into(),
            note: "why".into(),
            note_es: "por qué".into(),
            source: "arithmetic".into(),
        };
        let sheet = vec![
            fig("seconds-per-day", 86_400.0),
            fig("peak-factor", 3.0),
            fig("uuid", 16.0),
        ];
        let drill = DrillDef {
            id: "daily".into(),
            kind: DrillKind::Qps,
            prompt: "{n} a day".into(),
            prompt_es: "{n} al día".into(),
            inputs: [("n".to_string(), 86_400.0)].into(),
            formula: "n / 86400".into(),
            unit: "rps".into(),
            tolerance: 0.5,
            solution: "s".into(),
            solution_es: "s".into(),
            figures: vec!["seconds-per-day".into()],
        };
        let set = DrillSet {
            problem_id: "url-shortener".into(),
            drills: vec![drill],
            answers: vec![1.0],
        };
        let app = app_with(
            &temp_dir("numbers-deck"),
            vec![
                ka_store::DocRow {
                    kind: "numbers".into(),
                    id: "sheet".into(),
                    json: serde_json::to_string(&sheet).unwrap(),
                },
                ka_store::DocRow {
                    kind: "estimation".into(),
                    id: "url-shortener".into(),
                    json: serde_json::to_string(&set).unwrap(),
                },
            ],
        )
        .await;
        let deck = app.numbers_deck("2026-11-30", 5).await.unwrap();
        assert_eq!(deck.len(), 3);
        assert!(deck.iter().all(|c| !c.due && c.item.options.len() == 4));
        // The same day gives the same order; the answer is never sent.
        assert_eq!(app.numbers_deck("2026-11-30", 5).await.unwrap(), deck);
        assert!(!serde_json::to_string(&deck).unwrap().contains("why"));
        let day = deck.iter().find(|c| c.figure == "seconds-per-day").unwrap();
        assert_eq!(
            day.drills,
            vec![DrillLink {
                problem_id: "url-shortener".into(),
                drill_id: "daily".into()
            }]
        );
        // Miss one and get one right on the 30th.
        let q = ka_core::numbers::number_card(&sheet[0]);
        let wrong = (q.answer + 1) % 4;
        let r = app
            .answer_quiz("number:seconds-per-day:1", wrong, "2026-11-30")
            .await
            .unwrap();
        assert!(!r.correct && r.due_on.is_some());
        let right = ka_core::numbers::number_card(&sheet[1]).answer;
        assert!(
            app.answer_quiz("number:peak-factor:1", right, "2026-11-30")
                .await
                .unwrap()
                .correct
        );
        // The next day: the miss comes first, the right one is gone, the unseen one follows.
        let next = app.numbers_deck("2026-12-01", 5).await.unwrap();
        let ids: Vec<&str> = next.iter().map(|c| c.figure.as_str()).collect();
        assert_eq!(ids, vec!["seconds-per-day", "uuid"]);
        assert!(next[0].due && !next[1].due);
        assert_eq!(app.numbers_deck("2026-12-01", 1).await.unwrap().len(), 1);
    }

    #[tokio::test]
    async fn drills_hide_their_answers_until_checked() {
        use ka_core::estimate::{Closeness, DrillDef, DrillKind};
        let def = DrillDef {
            id: "qps".into(),
            kind: DrillKind::Qps,
            prompt: "{daily} a day".into(),
            prompt_es: "{daily} al día".into(),
            inputs: [("daily".to_string(), 8_640_000.0)].into(),
            formula: "daily / 86400".into(),
            unit: "rps".into(),
            tolerance: 0.5,
            solution: "{daily} / 86,400 = {answer}".into(),
            solution_es: "{daily} / 86 400 = {answer}".into(),
            figures: vec![],
        };
        let set = DrillSet {
            problem_id: "url-shortener".into(),
            drills: vec![def],
            answers: vec![100.0],
        };
        let dir = temp_dir("drills");
        let app = app_with(
            &dir,
            vec![ka_store::DocRow {
                kind: "estimation".into(),
                id: "url-shortener".into(),
                json: serde_json::to_string(&set).unwrap(),
            }],
        )
        .await;
        let drills = app.drills(None).await.unwrap();
        assert_eq!(drills.len(), 1);
        let json = serde_json::to_string(&drills).unwrap();
        for hidden in ["answer", "formula", "solution", "tolerance"] {
            assert!(!json.contains(hidden), "{hidden}: {json}");
        }
        assert!(app.drills(Some("pastebin")).await.unwrap().is_empty());

        let miss = app
            .check_estimate("url-shortener", "qps", 400.0)
            .await
            .unwrap();
        assert_eq!((miss.ok, miss.closeness), (false, Closeness::TooHigh));
        let hit = app
            .check_estimate("url-shortener", "qps", 120.0)
            .await
            .unwrap();
        assert!(hit.ok);
        assert_eq!(hit.answer, 100.0);
        assert_eq!(hit.solution, "{daily} / 86,400 = {answer}");
        assert_eq!(hit.inputs.get("daily"), Some(&8_640_000.0));
        let s = app.estimate_statuses().await.unwrap();
        assert_eq!((s[0].tries, s[0].done), (2, true));
        assert_eq!(
            app.check_estimate("url-shortener", "nope", 1.0)
                .await
                .unwrap_err()
                .code,
            AppErrorCode::NotFound
        );
        assert_eq!(
            app.check_estimate("url-shortener", "qps", f64::NAN)
                .await
                .unwrap_err()
                .code,
            AppErrorCode::InvalidInput
        );
    }

    #[tokio::test]
    async fn a_flaw_drill_is_judged_and_recorded_as_a_problem() {
        use ka_core::flaw::FlawDef;
        let def: FlawDef = toml::from_str(
            r#"
id = "tiny"
number = 1
title = "Tiny"
title_es = "Diminuto"
story = "One app."
story_es = "Una app."
symptom = "It breaks."
symptom_es = "Se rompe."
target_test = "normal"
explanation = "Because."
explanation_es = "Porque."
kinds = ["app"]

[scenario.nfr]
peak_rps = 100
p95_ms = 100
availability = 0.99
budget_usd = 1000

[[scenario.request_types]]
id = "read"
share = 1.0
route = ["compute"]

[[scenario.tests]]
id = "normal"
name = "Normal day"
name_es = "Un día normal"
duration_s = 5

[scenario.pass]
error_rate = 0.01
"#,
        )
        .unwrap();
        let reg = ka_core::registry();
        let mut fixed = ka_core::Design::empty("fixed", "Fixed");
        let node = |id: &str, kind, flavour| ka_core::Node {
            id: id.into(),
            kind,
            flavour,
            label: String::new(),
            position: ka_core::Point { x: 0.0, y: 0.0 },
            props: Default::default(),
            group_id: None,
        };
        fixed.nodes = vec![
            node("c", ka_core::ComponentKind::Client, ka_core::Flavour::Web),
            node("a", ka_core::ComponentKind::App, ka_core::Flavour::Go),
        ];
        fixed.edges = vec![ka_core::Edge {
            id: "e".into(),
            from: "c".into(),
            to: "a".into(),
            protocol: ka_core::Protocol::Http,
        }];
        let kbarch = String::from_utf8(crate::kbarch::to_bytes(&fixed, &reg).unwrap()).unwrap();
        let doc = FlawDoc {
            def,
            hints_en: vec!["a".into(), "b".into(), "c".into()],
            hints_es: vec!["a".into(), "b".into(), "c".into()],
            hints_pt: Vec::new(),
            broken: kbarch.clone(),
            fixed: kbarch,
            ref_cost: 70.0,
            ref_p95_ms: 6.0,
            which: None,
        };
        let app = app_with(
            &temp_dir("flaw"),
            vec![ka_store::DocRow {
                kind: "flaw".into(),
                id: "tiny".into(),
                json: serde_json::to_string(&doc).unwrap(),
            }],
        )
        .await;
        let list = app.list_flaws().await.unwrap();
        assert_eq!((list[0].id.as_str(), list[0].solved), ("tiny", false));
        // Its picture is the design to fix, without loads that would give the flaw away.
        let preview = app.problem_preview("flaw--tiny").await.unwrap();
        assert!(preview.design.is_some() && !preview.own);
        assert!(app.problem_loads("flaw--tiny").await.unwrap().is_empty());
        let brief = app.problem_brief("flaw--tiny").await.unwrap();
        assert!(
            brief.statement_en.contains("One app.") && brief.statement_en.contains("It breaks.")
        );
        assert!(brief.statement_es.contains("Qué falla"));
        assert_eq!(brief.editorial_en, None);
        assert!(brief.reference.is_none());
        // The drill opens on its broken design until the user has a draft of their own.
        assert_eq!(brief.draft.as_ref().map(|d| d.nodes.len()), Some(2));
        // An empty draft (autosaved from an empty canvas) still opens on the broken design...
        let mut empty = fixed.clone();
        empty.nodes.clear();
        empty.edges.clear();
        app.save_draft("flaw--tiny", &empty).await.unwrap();
        let brief = app.problem_brief("flaw--tiny").await.unwrap();
        assert_eq!(brief.draft.as_ref().map(|d| d.nodes.len()), Some(2));
        // ...and the user's own work is kept.
        app.save_draft("flaw--tiny", &fixed).await.unwrap();
        let brief = app.problem_brief("flaw--tiny").await.unwrap();
        assert_eq!(
            brief.draft.as_ref().map(|d| d.nodes.len()),
            Some(fixed.nodes.len())
        );
        let (problem, ref_cost) = app.problem_for_judging("flaw--tiny").await.unwrap();
        let j = crate::problems::judge_design(&problem, &fixed, &reg, ref_cost);
        assert_eq!(j.verdict, ka_judge::Verdict::Accepted);
        app.record_submission(&fixed, j, "2026-11-22")
            .await
            .unwrap();
        assert!(app.list_flaws().await.unwrap()[0].solved);
        let after = app.problem_brief("flaw--tiny").await.unwrap();
        assert_eq!(after.editorial_en.as_deref(), Some("Because."));
        assert!(after.reference.is_some());
        // A drill never shows in the problem list or as "Continue".
        assert!(app.list_problems().await.unwrap().is_empty());
        assert!(app.problem_brief("flaw--nope").await.is_err());
    }

    #[tokio::test]
    async fn path_progress_comes_from_what_was_done() {
        let path = PathDef {
            id: "foundations".into(),
            number: 1,
            title: "F".into(),
            title_es: "F".into(),
            blurb: "b".into(),
            blurb_es: "b".into(),
            items: vec![
                "guide:cache".into(),
                "concept:cache".into(),
                "guide:lb".into(),
                "flaw:tiny".into(),
            ],
        };
        let app = app_with(
            &temp_dir("paths"),
            vec![ka_store::DocRow {
                kind: "path".into(),
                id: "foundations".into(),
                json: serde_json::to_string(&path).unwrap(),
            }],
        )
        .await;
        app.set_guide_read(ka_core::ComponentKind::Cache, true)
            .await
            .unwrap();
        app.set_concept_played(ka_core::ComponentKind::Cache)
            .await
            .unwrap();
        let views = app.paths().await.unwrap();
        let done: Vec<bool> = views[0].items.iter().map(|i| i.done).collect();
        assert_eq!(done, [true, true, false, false]);
        assert_eq!(views[0].items[3].kind, PathItemKind::Flaw);
        assert_eq!(
            views[0].items[3].title, None,
            "a flaw that isn't in the content"
        );
    }

    /// I5: only a link the page itself lists opens, as a katabox:// URL built from its ids.
    #[tokio::test]
    async fn katabox_urls_come_from_the_page_links() {
        use ka_core::crosslinks::{KataboxKind, KataboxLink};
        let links = vec![KataboxLink {
            kind: KataboxKind::Learn,
            id: "linear/lru-cache".into(),
            title: "LRU cache".into(),
            title_es: "Caché LRU".into(),
        }];
        let app = app_with(
            &temp_dir("katabox-url"),
            vec![ka_store::DocRow {
                kind: "crosslinks".into(),
                id: "guide:cache".into(),
                json: serde_json::to_string(&links).unwrap(),
            }],
        )
        .await;
        assert_eq!(
            app.katabox_url("guide:cache", KataboxKind::Learn, "linear/lru-cache")
                .await
                .unwrap(),
            "katabox://learn/linear/lru-cache"
        );
        for (target, kind, id) in [
            ("guide:cache", KataboxKind::Problem, "linear/lru-cache"),
            ("guide:cache", KataboxKind::Learn, "linear/other"),
            ("guide:sql", KataboxKind::Learn, "linear/lru-cache"),
        ] {
            assert_eq!(
                app.katabox_url(target, kind, id).await.unwrap_err().code,
                AppErrorCode::InvalidInput
            );
        }
    }

    #[tokio::test]
    async fn a_lesson_on_a_path_is_done_once_played_to_the_end() {
        let path = PathDef {
            id: "foundations".into(),
            number: 1,
            title: "F".into(),
            title_es: "F".into(),
            blurb: "b".into(),
            blurb_es: "b".into(),
            items: vec![
                "sample:hello".into(),
                "guide:cache".into(),
                "guide:lb".into(),
            ],
        };
        let def = ka_core::story::SampleDef {
            id: "hello".into(),
            number: 1,
            title: "Hello".into(),
            title_es: "Hola".into(),
            summary: "s".into(),
            summary_es: "s".into(),
            problem: None,
            tour: false,
            steps: Vec::new(),
            quiz: Vec::new(),
            title_pt: None,
            summary_pt: None,
        };
        let dir = temp_dir("lesson-path");
        let content = dir.join("content.db");
        ka_store::write_content(
            &content,
            &ka_store::ContentData {
                docs: vec![ka_store::DocRow {
                    kind: "path".into(),
                    id: "foundations".into(),
                    json: serde_json::to_string(&path).unwrap(),
                }],
                samples: vec![ka_store::SampleRow {
                    id: "hello".into(),
                    number: 1,
                    def: serde_json::to_string(&def).unwrap(),
                    snapshots: Default::default(),
                }],
                ..Default::default()
            },
        )
        .await
        .unwrap();
        let app = App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: Some(content),
            packs_dir: None,
        })
        .await
        .unwrap();
        let item = |views: &[PathView]| views[0].items[0].clone();
        let before = item(&app.paths().await.unwrap());
        assert_eq!(before.kind, PathItemKind::Sample);
        assert_eq!(before.title.as_deref(), Some("Hello"));
        assert!(!before.done);
        app.set_sample_played("hello").await.unwrap();
        assert!(item(&app.paths().await.unwrap()).done);
        assert_eq!(
            app.set_sample_played("nope").await.unwrap_err().code,
            AppErrorCode::NotFound
        );
        assert_eq!(app.watched_samples().await.unwrap(), ["hello"]);
        // U1: History lists the lesson; nothing else was done.
        let h = app.history().await.unwrap();
        assert_eq!(
            h.lessons.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(),
            ["hello"]
        );
        assert!(h.runs.is_empty() && h.interviews.is_empty());
    }

    /// 1.1: "Which one?" says what can be picked and never which one it is; only the right pick
    /// brings the repair. Its replays are open from the start, zones too, and nothing else is.
    #[tokio::test]
    async fn which_one_keeps_its_answer_until_it_is_picked() {
        use ka_core::flaw::{FlawDef, WhichMeasured};
        struct Drop;
        impl crate::live::FrameSink for Drop {
            fn send(&mut self, _: Vec<u8>) -> bool {
                true
            }
        }
        let root =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content/flaws/two-zones");
        let read = |f: &str| std::fs::read_to_string(root.join(f)).unwrap();
        let def: FlawDef = toml::from_str(&read("flaw.toml")).unwrap();
        let which = def.which.clone().unwrap();
        let answer = which.part(&which.answer).unwrap().clone();
        let doc = FlawDoc {
            hints_en: vec!["a".into(), "b".into(), "c".into()],
            hints_es: vec!["a".into(), "b".into(), "c".into()],
            hints_pt: vec!["a".into(), "b".into(), "c".into()],
            broken: read("broken.kbarch"),
            fixed: read("fixed.kbarch"),
            ref_cost: 850.0,
            ref_p95_ms: 30.0,
            which: Some(WhichMeasured {
                at_s: 20.0,
                failed: (0..which.parts.len()).map(|i| i as f64 / 100.0).collect(),
                calm_failed: 0.0,
                busiest: 0.1,
                cost: 850.0,
                mended_failed: 0.07,
                mended_cost: 850.0,
            }),
            def,
        };
        let app = app_with(
            &temp_dir("which"),
            vec![ka_store::DocRow {
                kind: "flaw".into(),
                id: "two-zones".into(),
                json: serde_json::to_string(&doc).unwrap(),
            }],
        )
        .await;
        assert!(app.list_flaws().await.unwrap()[0].which);
        let first = app.flaw_which("two-zones").await.unwrap();
        let sent = serde_json::to_string(&first).unwrap();
        for secret in ["answer", &answer.say.en, &answer.seen.es, "mend"] {
            assert!(!sent.contains(secret), "{secret} in {sent}");
        }
        assert_eq!(first.parts.len(), which.parts.len());

        for (i, p) in which.parts.iter().enumerate() {
            for id in &p.ids {
                let off = app.flaw_switch_off("two-zones", id).await.unwrap();
                assert_eq!(off.found, *id == which.answer);
                assert_eq!(off.mend.is_some(), off.found);
                assert_eq!(off.failed, i as f64 / 100.0);
            }
        }
        let gone = app.flaw_switch_off("two-zones", "nobody").await;
        assert_eq!(gone.unwrap_err().code, AppErrorCode::NotFound);

        // Its replays are open before it is solved.
        for part in [None, Some("zone-a"), Some("db"), Some("app-1")] {
            let r = crate::runs::RunRequest {
                preset: crate::sandbox::SandboxPreset::Normal,
                problem: None,
                lesson: None,
                loss: Some(crate::asking::LossReplay {
                    problem_id: "flaw--two-zones".into(),
                    part: part.map(str::to_owned),
                }),
                speed: 1.0,
                chaos: vec![],
                start_s: 0.0,
                duration_s: None,
            };
            app.start_run(&first.design, r, Drop)
                .await
                .unwrap_or_else(|e| panic!("{part:?}: {e:?}"));
        }
        // The brief speaks Portuguese, and keeps the explanation for later.
        let brief = app.problem_brief("flaw--two-zones").await.unwrap();
        assert!(
            !serde_json::to_string(&brief)
                .unwrap()
                .contains(&doc.def.explanation_pt)
        );
    }
}
