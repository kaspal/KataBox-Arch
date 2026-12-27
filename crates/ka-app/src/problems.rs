//! Problems behind the commands: the catalogue with the user's progress, a problem's brief
//! (never a hidden test's definition), hints, drafts, submissions and progress counts.
//! Judging is pure and slow-ish, so `judge_design` takes no `&App`: the command runs it off
//! the async runtime, then `record_submission` stores it.

use ka_core::problem::{Difficulty, Nfr, ProblemDef};
use ka_core::{Design, Registry};
use ka_judge::{Judgement, Verdict};
use serde::Serialize;

use crate::{App, AppError, AppErrorCode, Result};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ProblemSummary {
    pub id: String,
    pub number: u32,
    pub set: u32,
    pub difficulty: Difficulty,
    pub title_en: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    pub teaches_en: String,
    pub teaches_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub teaches_pt: Option<String>,
    pub tags: Vec<String>,
    /// None until a submission; then "attempted" or "solved".
    pub status: Option<String>,
    pub best_score: Option<i64>,
    /// The cheapest Accepted submission's monthly cost.
    pub best_cost: Option<f64>,
    /// The name of the pack it came from (M6.4); None for built-in problems.
    pub pack: Option<String>,
    /// `core`, `ai` or `de` (M8).
    pub track: String,
    /// The "same SLO, half the cost" challenge, when the problem has one (M8.5).
    pub challenge: Option<ChallengeState>,
    /// Strict mode, where a design is known that passes it (ADR 0041).
    pub strict: Option<StrictState>,
    /// A6 (screen 10): the reference design's key pieces, up to three kinds, drawn as tiny
    /// shapes on the problem's row: data and messaging first, then compute; clients, DNS and
    /// load balancers are left out (every design has them).
    pub pieces: Vec<ka_core::ComponentKind>,
    /// N4: the problem's twist ids (open each as `<problem>~<twist>`).
    pub twists: Vec<String>,
}

/// The kinds a row shows for a reference design (see `ProblemSummary::pieces`).
pub fn key_pieces(reference: &str) -> Vec<ka_core::ComponentKind> {
    use ka_core::ComponentKind as K;
    let Ok(design) = serde_json::from_str::<Design>(reference) else {
        return Vec::new();
    };
    let rank = |k: K| -> u8 {
        match k {
            K::Client | K::Dns | K::Lb => 9,
            K::Sql
            | K::Nosql
            | K::Cache
            | K::Object
            | K::Search
            | K::Vector
            | K::Warehouse
            | K::Lakehouse
            | K::Tsdb
            | K::Graph => 0,
            K::Queue | K::Stream | K::Pubsub | K::Dlq | K::Streamproc | K::Mqtt | K::Connector => 1,
            K::Infer
            | K::Batch
            | K::Media
            | K::Worker
            | K::Ws
            | K::Idp
            | K::External
            | K::Coord => 2,
            _ => 3,
        }
    };
    let mut kinds: Vec<K> = Vec::new();
    for n in &design.nodes {
        if rank(n.kind) < 9 && !kinds.contains(&n.kind) {
            kinds.push(n.kind);
        }
    }
    // Stable by rank: the design's own order breaks ties.
    kinds.sort_by_key(|k| rank(*k));
    kinds.truncate(3);
    kinds
}

/// What the problem list shows beside the chosen row.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ProblemPreview {
    /// None for a problem from a pack that you have not started.
    pub design: Option<Design>,
    /// It is the user's own work.
    pub own: bool,
}

/// M8.5: a problem's challenge: its budget (a share of the reference's cost, and dollars),
/// and the user's best pass and tries.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ChallengeState {
    pub ratio: f64,
    pub target_cost: f64,
    pub best_cost: Option<f64>,
    pub solved: bool,
    pub attempts: i64,
}

/// Strict mode of a problem: whether a design of the user's ever survived everything. It never
/// touches the score.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct StrictState {
    pub passed: bool,
    pub attempts: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TestBrief {
    pub id: String,
    pub name: String,
    pub name_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub name_pt: Option<String>,
    pub hidden: bool,
    pub duration_s: f64,
    /// The test's own availability limit, when it differs from the problem's (visible
    /// tests only; a hidden test's limits show in Results after its verdict).
    pub availability: Option<f64>,
}

/// What a problem's latency limits measure (review F2): every request type's answer, every
/// type's completion (async work done), or a mix.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum LatencyMeasure {
    Response,
    Completion,
    Mixed,
}

impl LatencyMeasure {
    pub fn of(def: &ProblemDef) -> LatencyMeasure {
        use ka_core::scenario::Measure;
        let completion = def
            .request_types
            .iter()
            .filter(|t| t.measure == Measure::Completion)
            .count();
        match completion {
            0 => LatencyMeasure::Response,
            n if n == def.request_types.len() => LatencyMeasure::Completion,
            _ => LatencyMeasure::Mixed,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct RequestTypeBrief {
    pub id: String,
    pub name: Option<String>,
    pub name_es: Option<String>,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub name_pt: Option<String>,
    pub share: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ExternalBrief {
    pub name: String,
    pub median_ms: f64,
    pub p99_ms: f64,
    pub rate_limit: Option<f64>,
}

/// ADR 0026: a Portuguese text for the UI, None when the content has none (it shows English).
pub(crate) fn pt(s: &str) -> Option<String> {
    (!s.is_empty()).then(|| s.to_owned())
}

/// What the Solve page shows. Hidden tests come with their names only; hints only up to the
/// unlocked tier; the editorial and the reference only once solved.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ProblemBrief {
    pub summary: ProblemSummary,
    pub nfr: Nfr,
    /// The problem-wide p99 limit, when it has one (shown with the targets).
    pub p99_ms: Option<f64>,
    /// What the latency limits measure: the answer, the finished async work, or both.
    pub judged_on: LatencyMeasure,
    pub statement_en: String,
    pub statement_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub statement_pt: Option<String>,
    pub request_types: Vec<RequestTypeBrief>,
    pub externals: Vec<ExternalBrief>,
    /// H2: hosted model limits the problem pins (shown read-only on those cards).
    pub model_limits: Vec<ka_core::scenario::ModelLimit>,
    pub tests: Vec<TestBrief>,
    /// Unlocked tiers (0–3) and their text.
    pub hints_unlocked: i64,
    pub hints_en: Vec<String>,
    pub hints_es: Vec<String>,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub hints_pt: Option<Vec<String>>,
    pub solved: bool,
    pub editorial_en: Option<String>,
    pub editorial_es: Option<String>,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub editorial_pt: Option<String>,
    pub reference: Option<Design>,
    /// The reference's monthly cost and first-test p95, once solved (the cost vs speed chart).
    pub reference_point: Option<ReferencePoint>,
    /// N4: the problem's "what if" twists (locked until it is solved).
    pub twists: Vec<TwistBrief>,
    pub draft: Option<Design>,
    pub runs: i64,
}

/// N4: one twist on a problem's brief.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TwistBrief {
    /// `<problem>~<twist>`: open it like a problem.
    pub id: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    /// What changes; only once the problem is solved.
    pub brief: Option<String>,
    pub brief_es: Option<String>,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub brief_pt: Option<String>,
    pub locked: bool,
    /// "attempted" or "solved", when tried.
    pub status: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ReferencePoint {
    pub cost_usd: f64,
    pub p95_ms: f64,
}

/// N1: a problem's cost vs latency chart. Every judged run (submission) on the first test,
/// the limits it is judged against, and once solved the reference and naive designs.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TradeOff {
    pub problem_id: String,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    pub budget_usd: f64,
    /// The first test's limits (the problem's, unless the test overrides them).
    pub p95_ms: Option<f64>,
    pub p99_ms: Option<f64>,
    pub error_rate: Option<f64>,
    /// Newest first.
    pub runs: Vec<ka_store::SubmissionSummary>,
    /// Only once solved (the reference is part of the editorial); None for packs and replays.
    pub points: Option<ka_core::problem::ProblemPoints>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SubmitResult {
    pub submission_id: i64,
    pub judgement: Judgement,
    /// The problem was solved by this submission for the first time.
    pub first_solve: bool,
    pub best_score: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Default)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DifficultyCount {
    pub total: u32,
    pub attempted: u32,
    pub solved: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Progress {
    pub easy: DifficultyCount,
    pub medium: DifficultyCount,
    pub hard: DifficultyCount,
    pub streak: i64,
    /// The next unsolved problem in catalogue order, and the most recently attempted one.
    pub recommended: Option<String>,
    pub continue_with: Option<String>,
    /// M8.5: challenges solved, and how many problems have one.
    pub challenges_solved: i64,
    pub challenges_total: i64,
}

fn store(e: ka_store::StoreError) -> AppError {
    AppError::from(e)
}

fn bad_content(e: impl std::fmt::Display) -> AppError {
    AppError::new(AppErrorCode::Internal, format!("content.db: {e}"))
}

/// Judge `design` on `problem` (pure; the command runs it off the async runtime).
pub fn judge_design(
    problem: &ProblemDef,
    design: &Design,
    registry: &Registry,
    ref_cost: f64,
) -> Judgement {
    ka_judge::judge(problem, design, registry, ref_cost)
}

impl App {
    pub(crate) async fn problem_row(&self, id: &str) -> Result<ka_store::ProblemRow> {
        // A Find-the-flaw drill is judged, run, drafted and recorded as the problem
        // `flaw--<id>` (M5.3).
        if let Some(flaw) = id.strip_prefix("flaw--") {
            return self.flaw_row(flaw).await;
        }
        // An outage replay (M10) is the problem `outage--<id>`.
        if let Some(outage) = id.strip_prefix("outage--") {
            return self.outage_row(outage).await;
        }
        // N8: a story chapter, `story--<chapter>`, open once the chapter before is solved.
        if let Some(chapter) = ka_core::growth::chapter_of(id) {
            return Box::pin(self.chapter_row(chapter)).await;
        }
        // N4: a twist of a problem, `<problem>~<twist>`, open once the problem is solved.
        if let Some((base, twist)) = ka_core::twist::split_twist_id(id) {
            return Box::pin(self.twist_row(base, twist)).await;
        }
        // A pack's problem (M6.4): `<pack>--<id>`, from that pack's own database.
        if id.contains("--") {
            return self
                .pack_problem(id)
                .await?
                .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("problem {id}")));
        }
        self.content()?
            .problem(id)
            .await
            .map_err(store)?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("problem {id}")))
    }

    /// The full definition, hidden tests included (stays in Rust).
    pub async fn problem_def(&self, id: &str) -> Result<ProblemDef> {
        serde_json::from_str(&self.problem_row(id).await?.def).map_err(bad_content)
    }

    /// The definition and reference cost a judgement needs.
    pub async fn problem_for_judging(&self, id: &str) -> Result<(ProblemDef, f64)> {
        let row = self.problem_row(id).await?;
        let def = serde_json::from_str(&row.def).map_err(bad_content)?;
        Ok((def, row.ref_cost))
    }

    fn summary(
        row: &ka_store::ProblemRow,
        def: &ProblemDef,
        status: Option<&ka_store::ProblemStatus>,
        best_cost: Option<f64>,
        challenge: Option<&ka_store::ChallengeResult>,
        strict: Option<StrictState>,
    ) -> ProblemSummary {
        ProblemSummary {
            id: row.id.clone(),
            number: def.number,
            set: def.set,
            difficulty: def.difficulty,
            title_en: row.title_en.clone(),
            title_es: row.title_es.clone(),
            title_pt: pt(&row.title_pt),
            teaches_en: row.teaches_en.clone(),
            teaches_es: row.teaches_es.clone(),
            teaches_pt: pt(&row.teaches_pt),
            tags: row.tags.clone(),
            status: status.map(|s| s.status.clone()),
            best_score: status.map(|s| s.best_score),
            best_cost,
            pack: None,
            track: row.track.clone(),
            challenge: row.challenge_ratio.map(|ratio| ChallengeState {
                ratio,
                target_cost: (row.ref_cost * ratio * 100.0).round() / 100.0,
                best_cost: challenge.and_then(|c| c.best_cost),
                solved: challenge.is_some_and(|c| c.solved_at.is_some()),
                attempts: challenge.map_or(0, |c| c.attempts),
            }),
            strict,
            pieces: key_pieces(&row.reference),
            twists: def.twists.iter().map(|t| t.id.clone()).collect(),
        }
    }

    /// M8.5: a challenge is judged like the problem, with its budget; it opens once the
    /// problem is solved.
    pub async fn challenge_for_judging(&self, id: &str) -> Result<(ProblemDef, f64)> {
        let row = self.problem_row(id).await?;
        let locked = || AppError::new(AppErrorCode::ChallengeLocked, format!("challenge of {id}"));
        let ratio = row.challenge_ratio.ok_or_else(locked)?;
        let solved = self
            .user
            .problem_statuses()
            .await
            .map_err(store)?
            .iter()
            .any(|s| s.problem_id == id && s.status == "solved");
        if !solved {
            return Err(locked());
        }
        let mut def: ProblemDef = serde_json::from_str(&row.def).map_err(bad_content)?;
        def.nfr.budget_usd = (row.ref_cost * ratio * 100.0).round() / 100.0;
        Ok((def, row.ref_cost))
    }

    /// M8.5: store a challenge try (its cost counts when it passed every test in budget).
    pub async fn record_challenge(&self, id: &str, judgement: &Judgement) -> Result<()> {
        let passed = (judgement.verdict == Verdict::Accepted).then_some(judgement.cost_month);
        self.user.record_challenge(id, passed).await.map_err(store)
    }

    async fn best_cost(&self, id: &str) -> Result<Option<f64>> {
        Ok(self
            .user
            .submissions(id)
            .await
            .map_err(store)?
            .iter()
            .filter(|s| s.verdict == "accepted")
            .map(|s| s.cost_usd)
            .min_by(f64::total_cmp))
    }

    /// The catalogue with the user's status and best score, in catalogue order.
    pub async fn list_problems(&self) -> Result<Vec<ProblemSummary>> {
        let mut rows: Vec<(Option<String>, ka_store::ProblemRow)> = self
            .content()?
            .problems()
            .await
            .map_err(store)?
            .into_iter()
            .map(|r| (None, r))
            .collect();
        // Installed packs' problems follow the built-in catalogue, pack by pack.
        for (pack, row) in self.pack_problems().await? {
            let name = self.pack_name_of(&row.id).await?.unwrap_or(pack);
            rows.push((Some(name), row));
        }
        let statuses = self.user.problem_statuses().await.map_err(store)?;
        let challenges = self.user.challenge_results().await.map_err(store)?;
        let stricts = self.strict_states().await?;
        let mut out = Vec::new();
        for (pack, row) in &rows {
            let def: ProblemDef = serde_json::from_str(&row.def).map_err(bad_content)?;
            let status = statuses.iter().find(|s| s.problem_id == row.id);
            let best = if status.is_some() {
                self.best_cost(&row.id).await?
            } else {
                None
            };
            let challenge = challenges.iter().find(|c| c.problem_id == row.id);
            let strict = stricts.get(&row.id).cloned();
            let mut s = Self::summary(row, &def, status, best, challenge, strict);
            s.pack = pack.clone();
            out.push(s);
        }
        Ok(out)
    }

    /// The design a drill, a chapter or a twist starts from; none for other problems.
    async fn starting_design(&self, id: &str) -> Result<Option<Design>> {
        // A Find-the-flaw drill starts from its broken design (an empty canvas is never a
        // useful place to look for a flaw).
        if let Some(flaw) = id.strip_prefix("flaw--") {
            return Ok(Some(self.flaw_broken(flaw).await?));
        }
        // A replay's "Fix it" starts from the design as it was.
        if let Some(outage) = id.strip_prefix("outage--") {
            return Ok(Some(self.outage_as_it_was(outage).await?));
        }
        // N8: a story chapter starts from the player's best design of the chapter before.
        if let Some(chapter) = ka_core::growth::chapter_of(id) {
            return self.chapter_start(chapter).await;
        }
        // N4: a twist starts from the player's best accepted design of its problem.
        if let Some((base, _)) = ka_core::twist::split_twist_id(id) {
            return self.best_design(base).await;
        }
        Ok(None)
    }

    pub async fn problem_brief(&self, id: &str) -> Result<ProblemBrief> {
        let row = self.problem_row(id).await?;
        let def: ProblemDef = serde_json::from_str(&row.def).map_err(bad_content)?;
        let statuses = self.user.problem_statuses().await.map_err(store)?;
        let status = statuses.iter().find(|s| s.problem_id == id);
        let solved = status.is_some_and(|s| s.status == "solved");
        let unlocked = self.user.hints_unlocked(id).await.map_err(store)?;
        let take = |h: &[String]| h.iter().take(unlocked as usize).cloned().collect();
        let saved = match self.user.draft(id).await.map_err(store)? {
            Some(json) => crate::kbarch::parse(json.as_bytes(), &self.registry).ok(),
            None => None,
        };
        // While the user's draft is missing or empty, some problems start from a design.
        let draft = match saved {
            Some(d) if !d.nodes.is_empty() => Some(d),
            other => self.starting_design(id).await?.or(other),
        };
        let reference = if solved {
            crate::kbarch::parse(row.reference.as_bytes(), &self.registry).ok()
        } else {
            None
        };
        let twists = self.twist_briefs(id, &def, solved).await?;
        Ok(ProblemBrief {
            summary: Self::summary(
                &row,
                &def,
                status,
                self.best_cost(id).await?,
                self.user
                    .challenge_results()
                    .await
                    .map_err(store)?
                    .iter()
                    .find(|c| c.problem_id == id),
                self.strict_states().await?.remove(id),
            ),
            nfr: def.nfr.clone(),
            p99_ms: def.pass.p99_ms,
            judged_on: LatencyMeasure::of(&def),
            statement_en: row.statement_en.clone(),
            statement_es: row.statement_es.clone(),
            statement_pt: pt(&row.statement_pt),
            request_types: def
                .request_types
                .iter()
                .map(|t| RequestTypeBrief {
                    id: t.id.clone(),
                    name: t.name.clone(),
                    name_es: t.name_es.clone(),
                    name_pt: t.name_pt.clone().filter(|n| !n.is_empty()),
                    share: t.share,
                })
                .collect(),
            externals: def
                .externals
                .iter()
                .map(|x| ExternalBrief {
                    name: x.name.clone(),
                    median_ms: x.median_ms,
                    p99_ms: x.p99_ms,
                    rate_limit: x.rate_limit,
                })
                .collect(),
            model_limits: def.model_limits.clone(),
            tests: def
                .tests
                .iter()
                .map(|t| TestBrief {
                    id: t.id.clone(),
                    name: t.name.clone(),
                    name_es: t.name_es.clone(),
                    name_pt: pt(&t.name_pt),
                    hidden: t.hidden,
                    duration_s: t.duration_s,
                    availability: def
                        .pass_for(t)
                        .availability
                        .filter(|a| !t.hidden && *a != def.nfr.availability),
                })
                .collect(),
            hints_unlocked: unlocked,
            hints_en: take(&row.hints_en),
            hints_es: take(&row.hints_es),
            hints_pt: (!row.hints_pt.is_empty()).then(|| take(&row.hints_pt)),
            solved,
            editorial_en: solved.then(|| row.editorial_en.clone()),
            editorial_es: solved.then(|| row.editorial_es.clone()),
            editorial_pt: if solved { pt(&row.editorial_pt) } else { None },
            reference,
            reference_point: solved.then_some(ReferencePoint {
                cost_usd: row.ref_cost,
                p95_ms: row.ref_p95_ms,
            }),
            draft,
            twists,
            runs: self.user.run_count(id).await.map_err(store)?,
        })
    }

    pub async fn unlock_hint(&self, id: &str, tier: i64) -> Result<()> {
        self.problem_row(id).await?;
        if !(1..=3).contains(&tier) {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                format!("hint tier {tier}"),
            ));
        }
        self.user.unlock_hint(id, tier).await.map_err(store)
    }

    pub async fn save_draft(&self, id: &str, design: &Design) -> Result<()> {
        self.problem_row(id).await?;
        let bytes = crate::kbarch::to_bytes(design, &self.registry)?;
        self.user
            .save_draft(id, &String::from_utf8_lossy(&bytes))
            .await
            .map_err(store)
    }

    /// A problem's submissions, newest first (for the history and the cost/speed chart).
    /// N4: the row of `<base>~<twist>`: the base problem as the twist changes it, the twist's
    /// brief before the base statement, and the twist's reference and cost bar.
    async fn twist_row(&self, base: &str, twist: &str) -> Result<ka_store::ProblemRow> {
        let row = self.problem_row(base).await?;
        let def: ProblemDef = serde_json::from_str(&row.def).map_err(bad_content)?;
        let tw = def.twists.iter().find(|t| t.id == twist).ok_or_else(|| {
            AppError::new(AppErrorCode::NotFound, format!("twist {base}~{twist}"))
        })?;
        let solved = self
            .user
            .problem_statuses()
            .await
            .map_err(store)?
            .iter()
            .any(|s| s.problem_id == base && s.status == "solved");
        if !solved {
            return Err(AppError::new(
                AppErrorCode::TwistLocked,
                format!("{base} isn't solved yet"),
            ));
        }
        let twisted = ka_core::twist::apply_twist(&def, tw);
        let reference: Option<ka_core::twist::TwistReference> = match self
            .content()?
            .doc("twist", &twisted.id)
            .await
            .map_err(store)?
        {
            Some(d) => Some(serde_json::from_str(&d.json).map_err(bad_content)?),
            None => None,
        };
        let mut r = row.clone();
        r.id = twisted.id.clone();
        r.title_en = twisted.title.clone();
        r.title_es = twisted.title_es.clone();
        r.title_pt = twisted.title_pt.clone();
        r.nfr = serde_json::to_string(&twisted.nfr).map_err(bad_content)?;
        r.def = serde_json::to_string(&twisted).map_err(bad_content)?;
        r.statement_en = format!("## What if…\n\n{}\n\n{}", tw.brief, row.statement_en);
        r.statement_es = format!("## ¿Y si…?\n\n{}\n\n{}", tw.brief_es, row.statement_es);
        r.statement_pt = if tw.brief_pt.is_empty() || row.statement_pt.is_empty() {
            String::new()
        } else {
            format!("## E se…?\n\n{}\n\n{}", tw.brief_pt, row.statement_pt)
        };
        r.challenge_ratio = None;
        if let Some(reference) = reference {
            r.reference = reference.design;
            r.ref_cost = reference.ref_cost;
        }
        Ok(r)
    }

    /// N4: a solved problem's twists and whether each is solved (empty before solving, and for
    /// twists themselves).
    async fn twist_briefs(
        &self,
        id: &str,
        def: &ProblemDef,
        solved: bool,
    ) -> Result<Vec<TwistBrief>> {
        if ka_core::twist::split_twist_id(id).is_some() {
            return Ok(Vec::new());
        }
        let statuses = self.user.problem_statuses().await.map_err(store)?;
        Ok(def
            .twists
            .iter()
            .map(|t| {
                let tid = ka_core::twist::twist_problem_id(id, &t.id);
                TwistBrief {
                    status: statuses
                        .iter()
                        .find(|s| s.problem_id == tid)
                        .map(|s| s.status.clone()),
                    id: tid,
                    title: t.title.clone(),
                    title_es: t.title_es.clone(),
                    title_pt: pt(&t.title_pt),
                    brief: solved.then(|| t.brief.clone()),
                    brief_es: solved.then(|| t.brief_es.clone()),
                    brief_pt: if solved { pt(&t.brief_pt) } else { None },
                    locked: !solved,
                }
            })
            .collect())
    }

    /// N4: where a twist starts: the player's best accepted design of the base problem.
    pub(crate) async fn best_design(&self, base: &str) -> Result<Option<Design>> {
        let Some(best) = self
            .user
            .problem_statuses()
            .await
            .map_err(store)?
            .into_iter()
            .find(|s| s.problem_id == base)
            .and_then(|s| s.best_submission_id)
        else {
            return Ok(None);
        };
        Ok(match self.user.submission(best).await.map_err(store)? {
            Some(sub) => serde_json::from_str::<Design>(&sub.design).ok(),
            None => None,
        })
    }

    pub async fn submissions(&self, id: &str) -> Result<Vec<ka_store::SubmissionSummary>> {
        self.user.submissions(id).await.map_err(store)
    }

    /// The picture beside the problem list: your own design when you have one, else the obvious
    /// first one (never the reference), with the loads of a normal day. A design that cannot
    /// run yet is shown without loads.
    pub async fn problem_preview(&self, id: &str) -> Result<ProblemPreview> {
        let (design, own) = self.preview_design(id).await?;
        Ok(ProblemPreview { design, own })
    }

    /// How busy each part of that design is on the problem's own normal day. It needs a run of the
    /// simulator, so it comes after the picture, never with it.
    pub async fn problem_loads(&self, id: &str) -> Result<Vec<crate::quiet::QuietLoad>> {
        let (design, _) = self.preview_design(id).await?;
        // A drill's loads would give away what is wrong with it.
        let drill = id.starts_with("flaw--") || id.starts_with("outage--");
        match design {
            Some(d) if !drill => Ok(self
                .quiet_check(d, Some(id), || false)
                .await?
                .map(|c| c.loads)
                .unwrap_or_default()),
            _ => Ok(Vec::new()),
        }
    }

    /// The user's own draft of a problem, else its obvious first design; is it their own?
    async fn preview_design(&self, id: &str) -> Result<(Option<Design>, bool)> {
        self.problem_row(id).await?;
        let parse = |json: &str| crate::kbarch::parse(json.as_bytes(), &self.registry).ok();
        let mine = self.user.draft(id).await.map_err(store)?;
        let mine = mine.and_then(|json| parse(&json));
        let mine = mine.filter(|d| !d.nodes.is_empty());
        let own = mine.is_some();
        let design = match mine {
            Some(d) => Some(d),
            None => match self.starting_design(id).await? {
                Some(d) => Some(d),
                None => {
                    let first = self.content()?.doc("first", id).await.map_err(store)?;
                    first.and_then(|doc| parse(&doc.json))
                }
            },
        };
        Ok((design, own))
    }

    /// N1: the cost vs latency chart of a problem.
    pub async fn trade_off(&self, id: &str) -> Result<TradeOff> {
        let row = self.problem_row(id).await?;
        let def: ProblemDef = serde_json::from_str(&row.def).map_err(bad_content)?;
        let solved = self
            .user
            .problem_statuses()
            .await
            .map_err(store)?
            .iter()
            .any(|s| s.problem_id == id && s.status == "solved");
        let limits = def
            .tests
            .first()
            .map(|t| def.pass_for(t))
            .unwrap_or_default();
        let points = if solved && !id.contains("--") {
            match self.content()?.doc("points", id).await.map_err(store)? {
                Some(doc) => Some(serde_json::from_str(&doc.json).map_err(bad_content)?),
                None => None,
            }
        } else {
            None
        };
        Ok(TradeOff {
            problem_id: id.into(),
            title: row.title_en.clone(),
            title_es: row.title_es.clone(),
            title_pt: pt(&row.title_pt),
            budget_usd: def.nfr.budget_usd,
            p95_ms: limits.p95_ms,
            p99_ms: limits.p99_ms,
            error_rate: limits.error_rate,
            runs: self.user.submissions(id).await.map_err(store)?,
            points,
        })
    }

    pub async fn record_problem_run(&self, id: &str) -> Result<()> {
        self.user.record_run(id).await.map_err(store)
    }

    /// Store a judged submission (the design as submitted, the judgement) and update the
    /// problem's status. `local_day` is the user's date, `YYYY-MM-DD`.
    pub async fn record_submission(
        &self,
        design: &Design,
        judgement: Judgement,
        local_day: &str,
    ) -> Result<SubmitResult> {
        let before = self.user.problem_statuses().await.map_err(store)?;
        let was_solved = before
            .iter()
            .any(|s| s.problem_id == judgement.problem_id && s.status == "solved");
        let solved = judgement.verdict == Verdict::Accepted;
        self.remember_judged(design, &judgement);
        let verdict = serde_json::to_value(judgement.verdict)
            .ok()
            .and_then(|v| v.as_str().map(str::to_owned))
            .unwrap_or_default();
        let p95 = judgement.tests.first().map_or(0.0, |t| t.p95_ms);
        let (p99, error_rate) = judgement
            .tests
            .first()
            .map_or((0.0, 0.0), |t| (t.p99_ms, t.error_rate));
        let design_json = serde_json::to_string(design)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let results = serde_json::to_string(&judgement)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let id = self
            .user
            .record_submission(&ka_store::NewSubmission {
                problem_id: judgement.problem_id.clone(),
                design: design_json,
                verdict,
                score: i64::from(judgement.score.total),
                correctness: i64::from(judgement.score.correctness),
                cost_score: i64::from(judgement.score.cost),
                latency_score: i64::from(judgement.score.latency),
                cost_usd: judgement.cost_month,
                p95_ms: p95,
                p99_ms: p99,
                error_rate,
                results,
                solved,
                local_day: local_day.into(),
            })
            .await
            .map_err(|e| match e {
                ka_store::StoreError::Corrupt(m) => AppError::new(AppErrorCode::InvalidInput, m),
                other => store(other),
            })?;
        let best = self
            .user
            .problem_statuses()
            .await
            .map_err(store)?
            .into_iter()
            .find(|s| s.problem_id == judgement.problem_id)
            .map_or(0, |s| s.best_score);
        Ok(SubmitResult {
            submission_id: id,
            first_solve: solved && !was_solved,
            best_score: best,
            judgement,
        })
    }

    /// Solved and attempted per difficulty, the streak, and what to do next.
    pub async fn progress(&self, today: &str) -> Result<Progress> {
        let all = self.list_problems().await?;
        // Pack problems are recommended only when the user turns that on.
        let packs_too = self
            .user
            .get_setting("packs.recommend")
            .await
            .map_err(store)?
            == Some(serde_json::Value::Bool(true));
        let mut p = Progress {
            easy: DifficultyCount::default(),
            medium: DifficultyCount::default(),
            hard: DifficultyCount::default(),
            // F3 (ADR 0029): days in a row with the daily kata done.
            streak: i64::from(self.daily_streak(today).await?),
            recommended: all
                .iter()
                .filter(|s| packs_too || s.pack.is_none())
                .find(|s| s.status.as_deref() != Some("solved"))
                .map(|s| s.id.clone()),
            continue_with: None,
            challenges_solved: all
                .iter()
                .filter(|s| s.challenge.as_ref().is_some_and(|c| c.solved))
                .count() as i64,
            challenges_total: all.iter().filter(|s| s.challenge.is_some()).count() as i64,
        };
        for s in &all {
            let c = match s.difficulty {
                Difficulty::Easy => &mut p.easy,
                Difficulty::Medium => &mut p.medium,
                Difficulty::Hard => &mut p.hard,
            };
            c.total += 1;
            match s.status.as_deref() {
                Some("solved") => c.solved += 1,
                Some(_) => c.attempted += 1,
                None => {}
            }
        }
        let statuses = self.user.problem_statuses().await.map_err(store)?;
        p.continue_with = statuses
            .iter()
            .filter(|s| {
                s.status == "attempted"
                    && !s.problem_id.starts_with("flaw--")
                    && !s.problem_id.starts_with("outage--")
            })
            .max_by_key(|s| s.updated_at)
            .map(|s| s.problem_id.clone());
        Ok(p)
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use std::sync::mpsc::channel;

    use super::*;
    use crate::live::FrameSink;

    #[test]
    fn key_pieces_rank_data_then_messaging_then_compute() {
        let d = r#"{"schema_version":4,"id":"x","name":"x","problem_id":null,"nodes":[
            {"id":"c","kind":"client","flavour":"web","label":"","position":{"x":0,"y":0},"props":{},"group_id":null},
            {"id":"a","kind":"app","flavour":"go","label":"","position":{"x":0,"y":0},"props":{},"group_id":null},
            {"id":"q","kind":"queue","flavour":"sqs","label":"","position":{"x":0,"y":0},"props":{},"group_id":null},
            {"id":"r","kind":"cache","flavour":"redis","label":"","position":{"x":0,"y":0},"props":{},"group_id":null},
            {"id":"p","kind":"sql","flavour":"postgresql","label":"","position":{"x":0,"y":0},"props":{},"group_id":null}],
            "edges":[],"groups":[],"notes":[],"viewport":{"x":0,"y":0,"zoom":1}}"#;
        use ka_core::ComponentKind as K;
        assert_eq!(key_pieces(d), vec![K::Cache, K::Sql, K::Queue]);
        assert!(key_pieces("not json").is_empty());
    }
    use crate::runs::{ProblemTest, RunRequest};
    use crate::testutil::temp_dir;
    use crate::{AppPaths, SandboxPreset};
    use ka_core::{ComponentKind as K, Edge, Flavour, Node, Point, PropValue, Protocol};

    const PROBLEM: &str = r#"
id = "demo"
number = 1
set = 1
difficulty = "easy"
title = "Demo"
title_es = "Demo"
teaches = "Scaling"
teaches_es = "Escalar"

[nfr]
peak_rps = 2000
p95_ms = 100
availability = 0.999
budget_usd = 2000

[[request_types]]
id = "read"
share = 1.0
route = ["compute", "datastore"]

[[tests]]
id = "normal"
name = "Normal day"
name_es = "Un dia normal"
duration_s = 10

[[tests]]
id = "dbdies"
name = "Database dies"
name_es = "La base de datos cae"
hidden = true
duration_s = 10
chaos = [{ latency = { kind = "sql", add_ms = 1, at = 5, for = 2 } }]

[pass]
error_rate = 0.001
"#;

    fn node(id: &str, kind: K, flavour: Flavour, props: &[(&str, f64)]) -> Node {
        Node {
            id: id.into(),
            kind,
            flavour,
            label: String::new(),
            position: Point { x: 0.0, y: 0.0 },
            props: props
                .iter()
                .map(|(k, v)| ((*k).to_owned(), PropValue::Number(*v)))
                .collect(),
            group_id: None,
        }
    }

    pub(crate) fn design() -> Design {
        let mut d = Design::empty("d", "D");
        d.problem_id = Some("demo".into());
        d.nodes = vec![
            node("client", K::Client, Flavour::Web, &[]),
            node("app", K::App, Flavour::Go, &[("instances", 4.0)]),
            node("db", K::Sql, Flavour::Postgresql, &[]),
        ];
        let e = |id: &str, from: &str, to: &str, protocol| Edge {
            id: id.into(),
            from: from.into(),
            to: to.into(),
            protocol,
        };
        d.edges = vec![
            e("e1", "client", "app", Protocol::Http),
            e("e2", "app", "db", Protocol::Query),
        ];
        d
    }

    /// The demo problem's content row (also the base of the story tests).
    pub(crate) fn demo_row(challenge_ratio: Option<f64>) -> ka_store::ProblemRow {
        let def: ProblemDef = toml::from_str(PROBLEM).unwrap();
        let r = ka_core::registry();
        let reference = String::from_utf8(crate::kbarch::to_bytes(&design(), &r).unwrap()).unwrap();
        ka_store::ProblemRow {
            id: "demo".into(),
            number: 1,
            set: 1,
            difficulty: "easy".into(),
            title_en: "Demo".into(),
            title_es: "Demo".into(),
            title_pt: Default::default(),
            teaches_en: "Scaling".into(),
            teaches_es: "Escalar".into(),
            teaches_pt: Default::default(),
            tags: vec!["scaling".into()],
            nfr: serde_json::to_string(&def.nfr).unwrap(),
            def: serde_json::to_string(&def).unwrap(),
            statement_en: "# Demo".into(),
            statement_es: "# Demo".into(),
            statement_pt: Default::default(),
            hints_en: vec!["one".into(), "two".into(), "three".into()],
            hints_es: vec!["uno".into(), "dos".into(), "tres".into()],
            hints_pt: Default::default(),
            editorial_en: "Editorial".into(),
            editorial_es: "Editorial".into(),
            editorial_pt: Default::default(),
            reference,
            ref_cost: 500.0,
            ref_p95_ms: 30.0,
            track: "core".into(),
            challenge_ratio,
        }
    }

    pub(crate) async fn app() -> App {
        app_with(None).await
    }

    async fn app_with(challenge_ratio: Option<f64>) -> App {
        let dir = temp_dir("problems");
        let row = demo_row(challenge_ratio);
        let content = dir.join("content.db");
        ka_store::write_content(
            &content,
            &ka_store::ContentData {
                meta: vec![],
                problems: vec![row],
                samples: vec![],
                guide: vec![],
                concepts: vec![],
                patterns: vec![],
                decide: vec![],
                glossary: vec![],
                docs: vec![ka_store::DocRow {
                    kind: "points".into(),
                    id: "demo".into(),
                    json: r#"{"reference":{"cost_usd":500.0,"p95_ms":30.0,"p99_ms":55.0,"error_rate":0.0},
                        "naive":{"cost_usd":210.0,"p95_ms":900.0,"p99_ms":2400.0,"error_rate":0.08}}"#
                        .into(),
                }],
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

    /// M8.5: the challenge is locked until the problem is solved, then judged against its
    /// budget (a share of the reference's cost) and recorded with its best pass.
    #[tokio::test]
    async fn the_cost_challenge_opens_once_solved() {
        let plain = app().await;
        assert!(plain.list_problems().await.unwrap()[0].challenge.is_none());
        let app = app_with(Some(0.5)).await;
        let c = app.list_problems().await.unwrap()[0]
            .challenge
            .clone()
            .unwrap();
        assert_eq!((c.ratio, c.target_cost, c.solved), (0.5, 250.0, false));
        let locked = app.challenge_for_judging("demo").await.unwrap_err();
        assert_eq!(locked.code, AppErrorCode::ChallengeLocked);
        let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let j = judge_design(&def, &design(), app.registry(), ref_cost);
        app.record_submission(&design(), j, "2026-11-22")
            .await
            .unwrap();
        let (cdef, _) = app.challenge_for_judging("demo").await.unwrap();
        assert_eq!(cdef.nfr.budget_usd, 250.0);
        let cj = judge_design(&cdef, &design(), app.registry(), ref_cost);
        app.record_challenge("demo", &cj).await.unwrap();
        let c = app.list_problems().await.unwrap()[0]
            .challenge
            .clone()
            .unwrap();
        assert_eq!(c.attempts, 1);
        assert_eq!(c.solved, cj.verdict == Verdict::Accepted);
        let p = app.progress("2026-11-22").await.unwrap();
        assert_eq!(p.challenges_total, 1);
    }

    #[tokio::test]
    async fn a_problem_from_brief_to_solved() {
        let app = app().await;
        let list = app.list_problems().await.unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].status, None);

        let brief = app.problem_brief("demo").await.unwrap();
        // Its one request type is judged on the answer (review F2).
        assert_eq!(brief.judged_on, LatencyMeasure::Response);
        assert_eq!(brief.tests.len(), 2);
        assert!(brief.tests[1].hidden);
        assert_eq!(brief.hints_unlocked, 0);
        assert!(brief.hints_en.is_empty());
        assert!(brief.reference.is_none() && brief.editorial_en.is_none());
        assert!(brief.reference_point.is_none());
        // The brief carries no hidden-test definition.
        let json = serde_json::to_string(&brief).unwrap();
        assert!(!json.contains("chaos") && !json.contains("latency"));

        app.unlock_hint("demo", 2).await.unwrap();
        app.save_draft("demo", &design()).await.unwrap();
        let brief = app.problem_brief("demo").await.unwrap();
        assert_eq!(brief.hints_en, vec!["one", "two"]);
        assert_eq!(brief.draft.as_ref().map(|d| d.nodes.len()), Some(3));

        let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let j = judge_design(&def, &design(), app.registry(), ref_cost);
        assert_eq!(j.verdict, Verdict::Accepted, "{j:#?}");
        let res = app
            .record_submission(&design(), j, "2026-11-22")
            .await
            .unwrap();
        assert!(res.first_solve);
        assert!(res.best_score > 0);
        let again = app
            .record_submission(&design(), res.judgement.clone(), "2026-11-22")
            .await
            .unwrap();
        assert!(!again.first_solve);

        let brief = app.problem_brief("demo").await.unwrap();
        assert!(brief.solved);
        assert!(brief.editorial_en.is_some() && brief.reference.is_some());
        assert_eq!(
            brief.reference_point,
            Some(ReferencePoint {
                cost_usd: 500.0,
                p95_ms: 30.0
            })
        );
        let list = app.list_problems().await.unwrap();
        assert_eq!(list[0].status.as_deref(), Some("solved"));
        assert!(list[0].best_cost.is_some());
        let p = app.progress("2026-11-22").await.unwrap();
        assert_eq!((p.easy.total, p.easy.solved), (1, 1));
        // F3: the streak counts days with the daily kata done, not days with a submission.
        assert_eq!(p.streak, 0);
        assert_eq!(p.recommended, None);
        assert!(app.problem_brief("nope").await.is_err());
    }

    #[tokio::test]
    async fn twists_open_once_solved_and_start_from_the_best_design() {
        // N4: a twist is the problem changed one way, judged as `<problem>~<twist>`.
        let dir = temp_dir("twists");
        let mut def: ProblemDef = toml::from_str(PROBLEM).unwrap();
        def.twists = vec![ka_core::twist::TwistDef {
            id: "double".into(),
            title: "Twice the traffic".into(),
            title_es: "El doble de tráfico".into(),
            title_pt: Default::default(),
            brief: "A partner launch.".into(),
            brief_es: "Un lanzamiento.".into(),
            brief_pt: Default::default(),
            traffic_x: 2.0,
            budget_x: 1.5,
            chaos: vec![],
            residency: None,
            tests: vec![],
            pass: None,
        }];
        let r = ka_core::registry();
        let reference = String::from_utf8(crate::kbarch::to_bytes(&design(), &r).unwrap()).unwrap();
        let row = ka_store::ProblemRow {
            id: "demo".into(),
            number: 1,
            set: 1,
            difficulty: "easy".into(),
            title_en: "Demo".into(),
            title_es: "Demo".into(),
            title_pt: Default::default(),
            teaches_en: "Scaling".into(),
            teaches_es: "Escalar".into(),
            teaches_pt: Default::default(),
            tags: vec![],
            nfr: serde_json::to_string(&def.nfr).unwrap(),
            def: serde_json::to_string(&def).unwrap(),
            statement_en: "# Demo".into(),
            statement_es: "# Demo".into(),
            statement_pt: Default::default(),
            hints_en: vec!["a".into(), "b".into(), "c".into()],
            hints_es: vec!["a".into(), "b".into(), "c".into()],
            hints_pt: Default::default(),
            editorial_en: "E".into(),
            editorial_es: "E".into(),
            editorial_pt: Default::default(),
            reference: reference.clone(),
            ref_cost: 500.0,
            ref_p95_ms: 30.0,
            track: "core".into(),
            challenge_ratio: None,
        };
        let twist_doc = ka_core::twist::TwistReference {
            design: reference,
            ref_cost: 640.0,
        };
        let content = dir.join("content.db");
        ka_store::write_content(
            &content,
            &ka_store::ContentData {
                problems: vec![row],
                docs: vec![ka_store::DocRow {
                    kind: "twist".into(),
                    id: "demo~double".into(),
                    json: serde_json::to_string(&twist_doc).unwrap(),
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
        // Before solving: listed, locked, no brief, and not openable.
        let brief = app.problem_brief("demo").await.unwrap();
        assert_eq!(brief.twists.len(), 1);
        assert!(brief.twists[0].locked && brief.twists[0].brief.is_none());
        assert_eq!(
            app.problem_brief("demo~double").await.unwrap_err().code,
            AppErrorCode::TwistLocked
        );
        // Solve the problem.
        let (d, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let j = judge_design(&d, &design(), app.registry(), ref_cost);
        app.record_submission(&design(), j, "2026-11-30")
            .await
            .unwrap();
        let brief = app.problem_brief("demo").await.unwrap();
        assert_eq!(brief.twists[0].id, "demo~double");
        assert!(!brief.twists[0].locked);
        assert_eq!(brief.twists[0].brief.as_deref(), Some("A partner launch."));
        // The twist: its own title and numbers, its brief first, the best design as the start.
        let tb = app.problem_brief("demo~double").await.unwrap();
        assert_eq!(tb.summary.title_en, "Demo · Twice the traffic");
        assert_eq!(tb.nfr.peak_rps, def.nfr.peak_rps * 2.0);
        assert!(
            tb.statement_en
                .starts_with("## What if…\n\nA partner launch.")
        );
        assert_eq!(
            tb.draft.as_ref().map(|d| d.nodes.len()),
            Some(design().nodes.len())
        );
        assert!(tb.twists.is_empty());
        let (tdef, tcost) = app.problem_for_judging("demo~double").await.unwrap();
        assert_eq!(
            (tdef.nfr.budget_usd, tcost),
            (def.nfr.budget_usd * 1.5, 640.0)
        );
        // A twist is recorded and solved like a problem.
        let tj = judge_design(&tdef, &design(), app.registry(), tcost);
        let solved_twist = tj.verdict == Verdict::Accepted;
        app.record_submission(&design(), tj, "2026-11-30")
            .await
            .unwrap();
        let brief = app.problem_brief("demo").await.unwrap();
        assert_eq!(
            brief.twists[0].status.as_deref(),
            Some(if solved_twist { "solved" } else { "attempted" })
        );
        assert_eq!(
            app.problem_brief("demo~nope").await.unwrap_err().code,
            AppErrorCode::NotFound
        );
    }

    #[tokio::test]
    async fn a_design_document_measures_every_test_and_lists_cards_and_risks() {
        // N3: the document's numbers come from judging the design on the problem.
        let app = app().await;
        let doc = app.design_doc(&design(), Some("demo")).await.unwrap();
        let p = doc.problem.as_ref().unwrap();
        assert_eq!(p.title, "Demo");
        assert_eq!(doc.tests.len(), 2);
        // Not solved: the hidden test shows its verdict, not its numbers.
        assert!(doc.tests[0].p95_ms.is_some() && doc.tests[1].p95_ms.is_none());
        assert!(
            doc.cards
                .iter()
                .all(|c| c.kind != ka_core::ComponentKind::Client)
        );
        let total: f64 = doc.cards.iter().map(|c| c.cost_month).sum();
        assert!((doc.cost_month - total).abs() < 1e-9 && total > 0.0);
        assert!(doc.trade_off.is_some());
        // Without a problem it runs the Sandbox's normal traffic.
        let free = app.design_doc(&design(), None).await.unwrap();
        assert!(free.problem.is_none() && free.tests.is_empty() && free.cost_month > 0.0);
    }

    #[tokio::test]
    async fn the_trade_off_chart_shows_runs_and_after_solving_the_designs() {
        // N1: every judged run with its first-test summary; the reference and naive points
        // only once solved (they would give the answer away).
        let app = app().await;
        let t = app.trade_off("demo").await.unwrap();
        assert!(t.runs.is_empty() && t.points.is_none());
        let def: ProblemDef = toml::from_str(PROBLEM).unwrap();
        assert_eq!(t.budget_usd, def.nfr.budget_usd);
        assert_eq!(t.p95_ms, Some(def.nfr.p95_ms));

        let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let j = judge_design(&def, &design(), app.registry(), ref_cost);
        let first = j.tests[0].clone();
        app.record_submission(&design(), j, "2026-11-22")
            .await
            .unwrap();
        let t = app.trade_off("demo").await.unwrap();
        assert_eq!(t.runs.len(), 1);
        assert_eq!(t.runs[0].p99_ms, Some(first.p99_ms));
        assert_eq!(t.runs[0].error_rate, Some(first.error_rate));
        let pts = t.points.expect("solved: the designs show");
        assert_eq!(pts.reference.p99_ms, 55.0);
        assert_eq!(pts.naive.error_rate, 0.08);
        assert!(app.trade_off("nope").await.is_err());
    }

    #[tokio::test]
    async fn the_preview_shows_your_own_design_else_the_first_one() {
        let app = app().await;
        // No first design in this catalogue (as in a pack): nothing to show, and no error.
        let p = app.problem_preview("demo").await.unwrap();
        assert_eq!((p.design, p.own), (None, false));
        assert!(app.problem_loads("demo").await.unwrap().is_empty());
        app.save_draft("demo", &design()).await.unwrap();
        let p = app.problem_preview("demo").await.unwrap();
        let loads = app.problem_loads("demo").await.unwrap();
        assert!(p.own && !loads.is_empty());
        // Every part has a load but the client: people are not a part that can be busy.
        assert_eq!(p.design.unwrap().nodes.len() - 1, loads.len());
        assert!(app.problem_preview("nope").await.is_err());
        assert!(app.problem_loads("nope").await.is_err());
    }

    struct Collect(std::sync::mpsc::Sender<Vec<u8>>);
    impl FrameSink for Collect {
        fn send(&mut self, frame: Vec<u8>) -> bool {
            self.0.send(frame).is_ok()
        }
    }

    #[tokio::test]
    async fn a_hidden_test_replays_without_showing_its_chaos() {
        let app = app().await;
        let (tx, _rx) = channel();
        let req = |test: &str| RunRequest {
            preset: SandboxPreset::Normal,
            problem: Some(ProblemTest {
                problem_id: "demo".into(),
                test_id: test.into(),
            }),
            lesson: None,
            loss: None,
            speed: 1.0,
            chaos: Vec::new(),
            start_s: 3.0,
            duration_s: None,
        };
        let info = app
            .start_run(&design(), req("dbdies"), Collect(tx.clone()))
            .await
            .unwrap();
        assert!(info.chaos.is_empty(), "hidden chaos stays in Rust");
        assert_eq!(info.duration_s, 10.0);
        assert_eq!(info.start_s, 3.0);
        assert_eq!(
            app.start_run(&design(), req("missing"), Collect(tx))
                .await
                .unwrap_err()
                .code,
            AppErrorCode::NotFound
        );
    }

    #[tokio::test]
    async fn without_a_catalogue_problems_say_so() {
        let app = App::open(AppPaths {
            user_db: temp_dir("nocontent").join("user.db"),
            dev_data: true,
            content_db: None,
            packs_dir: None,
        })
        .await
        .unwrap();
        assert_eq!(
            app.list_problems().await.unwrap_err().code,
            AppErrorCode::ContentMissing
        );
    }

    // --- Animated export frames (M7b.2, review A7) -------------------------------------

    use crate::frames::{FramesRequest, FramesSource, step_frames};

    fn frames_req(source: FramesSource, from_s: f64, seconds: f64) -> FramesRequest {
        FramesRequest {
            source,
            from_s,
            seconds,
            fps: 30,
        }
    }

    fn sandbox() -> FramesSource {
        FramesSource::Sandbox {
            design: design(),
            preset: SandboxPreset::Normal,
        }
    }

    /// FNV-1a over the packed bytes: the golden for frames (any engine or frame-format change
    /// shows up here; `KA_UPDATE_GOLDENS=1` rewrites it).
    fn fnv(bytes: &[u8]) -> u64 {
        bytes.iter().fold(0xcbf2_9ce4_8422_2325, |h, b| {
            (h ^ u64::from(*b)).wrapping_mul(0x0100_0000_01b3)
        })
    }

    #[tokio::test]
    async fn export_frames_are_deterministic_and_match_a_live_run() {
        let app = app().await;
        let a = app
            .run_frames(frames_req(sandbox(), 1.0, 2.0))
            .await
            .unwrap();
        let b = app
            .run_frames(frames_req(sandbox(), 1.0, 2.0))
            .await
            .unwrap();
        assert_eq!(a, b, "the same request gives the same bytes");
        // The frames are what a live run stepped at 1/30 s from 1 s shows.
        let d = design();
        let r = app.registry().clone();
        let scenario = crate::sandbox::sandbox_scenario(&d, &r, SandboxPreset::Normal).unwrap();
        let compiled = std::sync::Arc::new(
            ka_sim::compile(&d, &r, &scenario, &ka_sim::SimOptions::default()).unwrap(),
        );
        let frames = step_frames(
            crate::live::LiveCore::new(compiled.clone(), &d, crate::runs::SANDBOX_SEED),
            1.0,
            2.0,
            30,
        );
        assert_eq!(frames.len(), 60);
        assert!(frames.iter().all(|f| &f[..4] == b"KAF1"));
        let info_len = u32::from_le_bytes(a[..4].try_into().unwrap()) as usize;
        assert!(
            a[4 + info_len..] == pack_frames_only(&frames)[..],
            "packed frames differ"
        );
        let golden =
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/golden/frames.fnv");
        let got = format!("{:016x}\n", fnv(&a));
        if std::env::var_os("KA_UPDATE_GOLDENS").is_some() {
            std::fs::create_dir_all(golden.parent().unwrap()).unwrap();
            std::fs::write(&golden, &got).unwrap();
        }
        let want = std::fs::read_to_string(&golden)
            .unwrap_or_default()
            .replace("\r\n", "\n");
        assert_eq!(
            got, want,
            "export frames changed; review, then KA_UPDATE_GOLDENS=1"
        );
    }

    /// The frames part of `pack`: `u32 n | (u32 len | frame)*`.
    fn pack_frames_only(frames: &[Vec<u8>]) -> Vec<u8> {
        let mut out = (frames.len() as u32).to_le_bytes().to_vec();
        for f in frames {
            out.extend_from_slice(&(f.len() as u32).to_le_bytes());
            out.extend_from_slice(f);
        }
        out
    }

    #[tokio::test]
    async fn exports_of_hidden_tests_stay_inside_what_results_show() {
        let app = app().await;
        let code = |r: Result<Vec<u8>>| r.unwrap_err().code;
        // A hidden test can't be asked for with any design.
        let hidden = FramesSource::Test {
            design: design(),
            problem_id: "demo".into(),
            test_id: "dbdies".into(),
        };
        assert_eq!(
            code(app.run_frames(frames_req(hidden, 0.0, 2.0)).await),
            AppErrorCode::ExportHiddenRefused
        );
        // A visible test can.
        let visible = FramesSource::Test {
            design: design(),
            problem_id: "demo".into(),
            test_id: "normal".into(),
        };
        assert!(app.run_frames(frames_req(visible, 0.0, 2.0)).await.is_ok());
        // A submission whose hidden test failed: only Replay's window, from 3 s.
        let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let mut j = judge_design(&def, &design(), app.registry(), ref_cost);
        let accepted = app
            .record_submission(&design(), j.clone(), "2026-11-22")
            .await
            .unwrap();
        let t = j.tests.iter_mut().find(|t| t.id == "dbdies").unwrap();
        t.verdict = Verdict::DroppedRequests;
        t.replay_at_s = Some(3.0);
        let failed = app
            .record_submission(&design(), j, "2026-11-22")
            .await
            .unwrap();
        let sub = |id: i64| FramesSource::Submission {
            submission_id: id,
            test_id: "dbdies".into(),
        };
        assert!(
            app.run_frames(frames_req(sub(failed.submission_id), 3.0, 7.0))
                .await
                .is_ok()
        );
        for (from, len) in [(2.0, 2.0), (9.0, 2.0)] {
            assert_eq!(
                code(
                    app.run_frames(frames_req(sub(failed.submission_id), from, len))
                        .await
                ),
                AppErrorCode::ExportHiddenRefused,
                "{from}+{len}"
            );
        }
        // An Accepted test has no Replay, so no export from Results.
        assert_eq!(
            code(
                app.run_frames(frames_req(sub(accepted.submission_id), 0.0, 2.0))
                    .await
            ),
            AppErrorCode::ExportHiddenRefused
        );
        assert_eq!(
            code(app.run_frames(frames_req(sub(999), 0.0, 2.0)).await),
            AppErrorCode::NotFound
        );
    }

    #[tokio::test]
    async fn export_frames_are_capped_and_one_at_a_time() {
        let app = app().await;
        let code = |r: Result<Vec<u8>>| r.unwrap_err().code;
        let mut bad = frames_req(sandbox(), 0.0, 2.0);
        bad.fps = 24;
        assert_eq!(code(app.run_frames(bad).await), AppErrorCode::InvalidInput);
        assert_eq!(
            code(app.run_frames(frames_req(sandbox(), 0.0, 61.0)).await),
            AppErrorCode::InvalidInput
        );
        app.exporting
            .store(true, std::sync::atomic::Ordering::Release);
        assert_eq!(
            code(app.run_frames(frames_req(sandbox(), 0.0, 1.0)).await),
            AppErrorCode::ExportBusy
        );
        app.exporting
            .store(false, std::sync::atomic::Ordering::Release);
        assert!(
            app.run_frames(frames_req(sandbox(), 0.0, 1.0))
                .await
                .is_ok()
        );
    }

    /// I3: the brief answers the requirement questions from the definition; the debrief scores
    /// a judged design and leaves an `interview` read mark, never a submission.
    #[tokio::test]
    async fn an_interview_answers_and_scores() {
        use ka_core::interview::InterviewAsk as A;
        let app = app().await;
        let answers = app.interview_answers("demo").await.unwrap();
        assert_eq!(answers.len(), A::ALL.len());
        let peak = answers.iter().find(|a| a.ask == A::PeakRps).unwrap();
        let def: ProblemDef = toml::from_str(PROBLEM).unwrap();
        assert_eq!(peak.value, Some(def.nfr.peak_rps));
        assert!(
            answers
                .iter()
                .find(|a| a.ask == A::Colours)
                .unwrap()
                .value
                .is_none()
        );
        let (problem, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let judgement = judge_design(&problem, &design(), app.registry(), ref_cost);
        let asked = vec![A::PeakRps, A::LatencyTarget, A::Colours];
        let r = app
            .interview_rubric("demo", &design(), asked, &judgement)
            .await
            .unwrap();
        // The reference design itself: every key piece is there.
        assert_eq!(r.pieces.points, r.pieces.max);
        assert_eq!(r.off_topic, [A::Colours]);
        assert_eq!(r.tests_total as usize, judgement.tests.len());
        assert_eq!(app.user.reads("interview").await.unwrap(), ["demo"]);
        assert!(app.submissions("demo").await.unwrap().is_empty());
    }

    /// I6: badges come from progress: an empty profile has none, an interview earns the first
    /// interview badge, and the demo's track counts its one problem.
    #[tokio::test]
    async fn badges_come_from_progress() {
        let app = app().await;
        let before = app.badges().await.unwrap();
        assert!(before.iter().all(|b| !b.earned));
        let track = before.iter().find(|b| b.id == "track-core-1").unwrap();
        assert_eq!((track.done, track.needed), (0, 1));
        let (problem, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let judgement = judge_design(&problem, &design(), app.registry(), ref_cost);
        app.interview_rubric("demo", &design(), vec![], &judgement)
            .await
            .unwrap();
        let after = app.badges().await.unwrap();
        assert!(
            after
                .iter()
                .find(|b| b.id == "interviews-1")
                .unwrap()
                .earned
        );
        assert!(
            !after
                .iter()
                .find(|b| b.id == "interviews-2")
                .unwrap()
                .earned
        );
    }

    /// A8.3: card costs add up to the judged cost (same test, same seed).
    #[tokio::test]
    async fn card_costs_add_up_to_the_judged_cost() {
        let app = app().await;
        let (problem, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let judged = judge_design(&problem, &design(), app.registry(), ref_cost);
        let costs = crate::compare::card_costs(&problem, &design(), app.registry()).unwrap();
        assert_eq!(costs.len(), design().nodes.len());
        let sum: f64 = costs.iter().map(|c| c.cost_month).sum();
        assert!(
            (sum - judged.cost_month).abs() < 0.01,
            "{sum} vs {}",
            judged.cost_month
        );
    }

    // --- Request sequence view (F2) ---------------------------------------------------

    use crate::sequence::SequenceSource;

    #[tokio::test]
    async fn the_sequence_view_follows_each_request_type_with_its_hop_latency() {
        let app = app().await;
        let source = || SequenceSource::Test {
            design: design(),
            problem_id: "demo".into(),
            test_id: "normal".into(),
        };
        let seq = app.request_sequence(source()).await.unwrap();
        assert_eq!(seq.types.len(), 1);
        let read = &seq.types[0];
        assert_eq!(read.id, "read");
        // The sample path starts at the client and reaches every card on the route.
        assert_eq!(read.hops[0].from, "client");
        let to: Vec<&str> = read.hops.iter().map(|h| h.to.as_str()).collect();
        assert!(to.contains(&"app"), "{to:?}");
        for h in &read.hops {
            assert!(h.net_ms > 0.0, "{h:?}");
            assert!(h.at_ms.is_some_and(|ms| ms > 0.0), "{h:?}");
        }
        // The same run gives the same view, and the Sandbox has one too.
        assert_eq!(app.request_sequence(source()).await.unwrap(), seq);
        let sandbox = app
            .request_sequence(SequenceSource::Sandbox {
                design: design(),
                preset: SandboxPreset::Normal,
            })
            .await
            .unwrap();
        assert!(!sandbox.types[0].hops.is_empty());
    }

    #[tokio::test]
    async fn the_sequence_view_plays_hidden_tests_as_live_runs_do() {
        // Lessons play hidden tests live; the view shows the same run's paths, no chaos.
        let app = app().await;
        let seq = app
            .request_sequence(SequenceSource::Test {
                design: design(),
                problem_id: "demo".into(),
                test_id: "dbdies".into(),
            })
            .await
            .unwrap();
        assert!(!seq.types[0].hops.is_empty());
        let missing = app
            .request_sequence(SequenceSource::Test {
                design: design(),
                problem_id: "demo".into(),
                test_id: "nope".into(),
            })
            .await
            .unwrap_err();
        assert_eq!(missing.code, AppErrorCode::NotFound);
    }

    // --- Daily kata (F3) ---------------------------------------------------------------

    #[tokio::test]
    async fn the_daily_kata_is_done_by_todays_accepted_submission_and_counts_for_the_streak() {
        let app = app().await;
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis();
        let today = ka_core::resolve::local_day(i64::try_from(now).unwrap(), 0);
        let k = app.daily_kata(&today.iso(), 0).await.unwrap();
        // The demo content has one problem, no twists and no drills.
        assert_eq!(k.problem.id, "demo");
        assert!(k.twist.is_none() && k.drill.is_none());
        assert!(!k.done && k.streak == 0 && k.days_done == 0);
        assert_eq!(
            app.daily_kata(&today.iso(), 0).await.unwrap(),
            k,
            "the same all day"
        );
        // No time for a kata that isn't done.
        assert_eq!(
            app.daily_time(&today.iso(), 600).await.unwrap_err().code,
            AppErrorCode::InvalidInput
        );

        let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
        let j = judge_design(&def, &design(), app.registry(), ref_cost);
        app.record_submission(&design(), j, &today.iso())
            .await
            .unwrap();
        let k = app.daily_kata(&today.iso(), 0).await.unwrap();
        assert!(k.problem.done && k.done);
        assert_eq!((k.streak, k.days_done, k.seconds), (1, 1, None));
        app.daily_time(&today.iso(), 754).await.unwrap();
        app.daily_time(&today.iso(), 900).await.unwrap();
        let k = app.daily_kata(&today.iso(), 0).await.unwrap();
        assert_eq!((k.seconds, k.best_seconds), (Some(754), Some(754)));
        // The streak in Progress is the daily streak, and still holds tomorrow.
        assert_eq!(app.progress(&today.iso()).await.unwrap().streak, 1);
        assert_eq!(app.progress(&today.plus(1).iso()).await.unwrap().streak, 1);
        assert_eq!(app.progress(&today.plus(2).iso()).await.unwrap().streak, 0);
        // Tomorrow's kata isn't done by today's submission.
        assert!(!app.daily_kata(&today.plus(1).iso(), 0).await.unwrap().done);

        assert_eq!(
            app.daily_kata("2026-13-01", 0).await.unwrap_err().code,
            AppErrorCode::InvalidInput
        );
        assert_eq!(
            app.daily_kata(&today.iso(), 900).await.unwrap_err().code,
            AppErrorCode::InvalidInput
        );
        assert_eq!(
            app.daily_time(&today.iso(), 90_000).await.unwrap_err().code,
            AppErrorCode::InvalidInput
        );
    }
}
