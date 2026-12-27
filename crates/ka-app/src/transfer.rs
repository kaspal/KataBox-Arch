//! Settings → Data (U3, ADR 0015): export progress to one `.kbarch.json` file and import one
//! back. Format `katabox-arch-export/v4` (v2 added AI history, v3 lessons, v4 the answers to
//! a reviewer's questions; older files still import). Import is strict — a size cap, the exact format, no
//! unknown fields, every value checked, every design parsed like an opened file — and merges by
//! key, the newer record winning, without ever losing progress. Only allow-listed settings
//! travel; nothing in a file is ever run.

use std::io::Read;
use std::path::Path;

use ka_store::ExportData;
use serde::{Deserialize, Serialize};

use crate::{App, AppError, AppErrorCode, Result};

/// The format every export writes. v2 (0.7.0) added the AI history sections, v3 (1.0.0) lessons,
/// v4 (1.1.0) the answers to a reviewer's questions.
pub const EXPORT_FORMAT: &str = "katabox-arch-export/v4";
/// Formats Import reads: older files simply lack the newer sections.
pub const IMPORT_FORMATS: [&str; 4] = [
    "katabox-arch-export/v1",
    "katabox-arch-export/v2",
    "katabox-arch-export/v3",
    EXPORT_FORMAT,
];
/// The prefix any version of the format starts with (a newer one is refused by name).
const FORMAT_PREFIX: &str = "katabox-arch-export/";
/// The largest file Import reads.
pub const IMPORT_MAX_BYTES: u64 = 32 * 1024 * 1024;
const MAX_ROWS: usize = 100_000;
const MAX_TEXT: usize = 4 * 1024 * 1024;
/// 2100-01-01 UTC: no record is from later than that.
const MAX_TIME: i64 = 4_102_444_800_000;
/// The read marks the app writes.
const READ_KINDS: [&str; 6] = ["guide", "pattern", "sample", "concept", "quiz", "interview"];

/// Settings that travel with an export: the UI's allow-list without developer tools. Backup
/// settings, the window's bounds and anything else stay on this machine.
pub fn exportable_setting(key: &str) -> bool {
    crate::settings::ui_may_access(key) && !key.starts_with("dev.")
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct ExportFile {
    format: String,
    /// UTC milliseconds.
    exported_at: i64,
    app_version: String,
    data: ExportData,
}

/// How many records of each kind a file holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TransferCounts {
    pub submissions: u32,
    pub problems: u32,
    pub drafts: u32,
    pub hints: u32,
    pub runs: u32,
    pub days: u32,
    pub reads: u32,
    pub estimates: u32,
    pub quiz: u32,
    pub reviews: u32,
    pub challenges: u32,
    pub ai_reviews: u32,
    pub ai_interviews: u32,
    /// Lessons, practice and growing systems.
    pub learning: u32,
    /// Answers to a reviewer's questions.
    pub review_answers: u32,
    /// Problems whose strict mode was tried.
    pub strict: u32,
    pub settings: u32,
}

fn counts(d: &ExportData) -> TransferCounts {
    let n = |v: usize| u32::try_from(v).unwrap_or(u32::MAX);
    TransferCounts {
        submissions: n(d.submissions.len()),
        problems: n(d.statuses.len()),
        drafts: n(d.drafts.len()),
        hints: n(d.hints.len()),
        runs: n(d.runs.len()),
        days: n(d.activity_days.len()),
        reads: n(d.reads.len()),
        estimates: n(d.estimates.len()),
        quiz: n(d.quiz_attempts.len()),
        reviews: n(d.review_cards.len()),
        challenges: n(d.challenges.len()),
        ai_reviews: n(d.ai_responses.len()),
        ai_interviews: n(d.ai_interviews.len()),
        learning: n(d.learning.len()),
        review_answers: n(d.review_answers.len()),
        strict: n(d.strict.len()),
        settings: n(d.settings.len()),
    }
}

/// What Import found in a file, before merging.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ImportPreview {
    /// Pass back to `import_apply` / `import_cancel`.
    pub id: u32,
    pub counts: TransferCounts,
    /// Records that already exist here (the newer one is kept).
    pub conflicts: u32,
    pub exported_at: i64,
    pub app_version: String,
}

/// What Import changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ImportResult {
    pub added: u32,
    pub updated: u32,
    pub unchanged: u32,
}

fn invalid(msg: impl Into<String>) -> AppError {
    AppError::new(AppErrorCode::ImportInvalid, msg)
}

fn check_id(what: &str, id: &str) -> Result<()> {
    let ok = !id.is_empty()
        && id.len() <= 128
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_.:~".contains(&b));
    if ok {
        Ok(())
    } else {
        Err(invalid(format!("{what}: bad id {id:?}")))
    }
}

fn check_time(what: &str, t: i64) -> Result<()> {
    if (0..=MAX_TIME).contains(&t) {
        Ok(())
    } else {
        Err(invalid(format!("{what}: bad time {t}")))
    }
}

fn check_day(what: &str, day: &str) -> Result<()> {
    if day.len() == 10 && ka_store::day_number(day).is_some() {
        Ok(())
    } else {
        Err(invalid(format!("{what}: bad day {day:?}")))
    }
}

fn check_text(what: &str, s: &str) -> Result<()> {
    if s.len() <= MAX_TEXT {
        Ok(())
    } else {
        Err(invalid(format!("{what}: too long")))
    }
}

/// Every value in range, every design and result readable. No database access.
fn validate(f: &ExportFile, registry: &ka_core::Registry) -> Result<()> {
    if !IMPORT_FORMATS.contains(&f.format.as_str()) {
        return Err(if f.format.starts_with(FORMAT_PREFIX) {
            AppError::new(
                AppErrorCode::ImportNewerFormat,
                format!("{} is not supported by this version", f.format),
            )
        } else {
            invalid(format!("not a KataBox Arch export: {:?}", f.format))
        });
    }
    check_time("exported_at", f.exported_at)?;
    if f.app_version.is_empty() || f.app_version.len() > 32 {
        return Err(invalid("app_version"));
    }
    let d = &f.data;
    let rows = d.settings.len()
        + d.submissions.len()
        + d.statuses.len()
        + d.drafts.len()
        + d.hints.len()
        + d.runs.len()
        + d.activity_days.len()
        + d.reads.len()
        + d.estimates.len()
        + d.quiz_attempts.len()
        + d.review_cards.len()
        + d.challenges.len()
        + d.ai_responses.len()
        + d.ai_interviews.len()
        + d.learning.len()
        + d.review_answers.len()
        + d.strict.len();
    if rows > MAX_ROWS {
        return Err(invalid(format!("more than {MAX_ROWS} records")));
    }
    for s in &d.settings {
        if !exportable_setting(&s.key) {
            return Err(invalid(format!("setting {:?} may not be imported", s.key)));
        }
        let len = serde_json::to_string(&s.value).map_or(usize::MAX, |v| v.len());
        if len > crate::settings::MAX_SETTING_BYTES {
            return Err(invalid(format!("setting {:?} is too large", s.key)));
        }
        check_time("setting", s.updated_at)?;
    }
    let design = |what: &str, text: &str| -> Result<()> {
        check_text(what, text)?;
        crate::kbarch::parse(text.as_bytes(), registry)
            .map(|_| ())
            .map_err(|e| invalid(format!("{what}: {}", e.message)))
    };
    for s in &d.submissions {
        let w = format!("submission {}", s.problem_id);
        check_id(&w, &s.problem_id)?;
        check_time(&w, s.created_at)?;
        if serde_json::from_value::<ka_judge::Verdict>(serde_json::Value::from(s.verdict.as_str()))
            .is_err()
        {
            return Err(invalid(format!("{w}: verdict {:?}", s.verdict)));
        }
        for v in [s.score, s.correctness, s.cost_score, s.latency_score] {
            if !(0..=100).contains(&v) {
                return Err(invalid(format!("{w}: score out of range")));
            }
        }
        if !(s.cost_usd.is_finite() && s.cost_usd >= 0.0 && s.p95_ms.is_finite() && s.p95_ms >= 0.0)
        {
            return Err(invalid(format!("{w}: cost or latency")));
        }
        design(&w, &s.design)?;
        check_text(&w, &s.results)?;
        serde_json::from_str::<serde_json::Value>(&s.results)
            .map_err(|e| invalid(format!("{w}: results: {e}")))?;
    }
    for s in &d.statuses {
        let w = format!("status {}", s.problem_id);
        check_id(&w, &s.problem_id)?;
        if s.status != "attempted" && s.status != "solved" {
            return Err(invalid(format!("{w}: {:?}", s.status)));
        }
        if !(0..=100).contains(&s.best_score) {
            return Err(invalid(format!("{w}: score out of range")));
        }
        check_time(&w, s.updated_at)?;
        if let Some(t) = s.first_solved_at {
            check_time(&w, t)?;
        }
    }
    for s in &d.drafts {
        let w = format!("draft {}", s.problem_id);
        check_id(&w, &s.problem_id)?;
        check_time(&w, s.updated_at)?;
        design(&w, &s.design)?;
    }
    for s in &d.hints {
        check_id("hint", &s.problem_id)?;
        check_time("hint", s.at)?;
        if !(1..=3).contains(&s.tier) {
            return Err(invalid("hint: tier 1-3"));
        }
    }
    for s in &d.runs {
        check_id("run", &s.problem_id)?;
        check_time("run", s.at)?;
    }
    for day in &d.activity_days {
        check_day("activity", day)?;
    }
    for s in &d.reads {
        if !READ_KINDS.contains(&s.kind.as_str()) {
            return Err(invalid(format!("read: kind {:?}", s.kind)));
        }
        check_id("read", &s.id)?;
        check_time("read", s.at)?;
    }
    for s in &d.estimates {
        check_id("estimate", &s.problem_id)?;
        check_id("estimate", &s.drill_id)?;
        check_time("estimate", s.at)?;
        if !s.answer.is_finite() {
            return Err(invalid("estimate: answer"));
        }
    }
    for s in &d.quiz_attempts {
        check_id("quiz", &s.question_id)?;
        check_day("quiz", &s.day)?;
        check_time("quiz", s.at)?;
    }
    for s in &d.review_cards {
        check_id("review", &s.question_id)?;
        check_day("review", &s.due_on)?;
        check_day("review", &s.last_on)?;
        if !(0..=100).contains(&s.step) || !(0..=10_000).contains(&s.lapses) {
            return Err(invalid("review: step or lapses"));
        }
    }
    for s in &d.challenges {
        check_id("challenge", &s.problem_id)?;
        if s.best_cost.is_some_and(|c| !c.is_finite() || c < 0.0)
            || !(0..=1_000_000).contains(&s.attempts)
        {
            return Err(invalid("challenge: cost or attempts"));
        }
        if let Some(t) = s.solved_at {
            check_time("challenge", t)?;
        }
    }
    for s in &d.ai_responses {
        check_ai_response(s)?;
    }
    for s in &d.ai_interviews {
        check_ai_interview(s)?;
    }
    for s in &d.learning {
        check_id("lesson", &s.id)?;
        check_time("lesson", s.updated_at)?;
        if let Some(t) = s.done_at {
            check_time("lesson", t)?;
        }
        let small = 0..=1000;
        if !small.contains(&s.step)
            || !small.contains(&s.reached)
            || s.best.is_some_and(|b| !small.contains(&b))
        {
            return Err(invalid("lesson: step or answers"));
        }
    }
    for s in &d.review_answers {
        check_id("answer", &s.problem_id)?;
        check_time("answer", s.updated_at)?;
        let print = s.design.is_empty()
            || s.design.len() == 64 && s.design.bytes().all(|b| b.is_ascii_hexdigit());
        // A question can name a card, whose id is the file's own: any short text.
        let question =
            (1..=256).contains(&s.question.len()) && !s.question.chars().any(char::is_control);
        if !print || !question {
            return Err(invalid("answer: design or question"));
        }
    }
    for s in &d.strict {
        check_id("strict", &s.problem_id)?;
        if let Some(at) = s.passed_at {
            check_time("strict", at)?;
        }
        if !(1..=1_000_000).contains(&s.attempts) {
            return Err(invalid("strict: attempts"));
        }
    }
    Ok(())
}

const AI_PROVIDERS: [&str; 2] = ["anthropic", "openai-compat"];

/// A provider a file may name. Development builds also read their own fake provider's rows.
fn known_ai_provider(p: &str) -> bool {
    AI_PROVIDERS.contains(&p) || (cfg!(debug_assertions) && p == "fake")
}

fn check_ai_text(what: &str, s: &str, max: usize) -> Result<()> {
    if s.len() > max
        || s.chars()
            .any(|c| c.is_control() && !matches!(c, '\n' | '\t'))
    {
        return Err(invalid(format!("{what}: too long or not text")));
    }
    Ok(())
}

/// An AI turn: a role, the user's words or the model's JSON, a time.
fn check_ai_turn(what: &str, t: &ka_store::AiTurnRec) -> Result<()> {
    if t.role != "user" && t.role != "ai" {
        return Err(invalid(format!("{what}: role")));
    }
    check_ai_text(what, &t.text, 64 * 1024)?;
    check_time(what, t.created_at)?;
    if let Some(p) = &t.phase {
        check_id(what, p)?;
    }
    if let Some(h) = &t.highlight {
        serde_json::from_str::<Vec<String>>(h)
            .map_err(|_| invalid(format!("{what}: highlight")))?;
    }
    Ok(())
}

fn check_ai_model(what: &str, provider: &str, model: &str, lang: &str) -> Result<()> {
    if !known_ai_provider(provider)
        || model.is_empty()
        || model.len() > 200
        || !crate::UI_LANGS.contains(&lang)
    {
        return Err(invalid(format!("{what}: provider, model or language")));
    }
    check_ai_text(what, model, 200)
}

/// A cached review or explanation from a file: its output must be JSON (it is shown only after
/// being parsed again, and nothing in it ever runs).
fn check_ai_response(s: &ka_store::AiResponseRec) -> Result<()> {
    let what = "ai review";
    if !matches!(s.feature.as_str(), "review" | "explain")
        || s.cache_key.len() != 64
        || !s.cache_key.bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err(invalid(format!("{what}: feature or key")));
    }
    check_ai_model(what, &s.provider, &s.model, &s.lang)?;
    if let Some(p) = &s.problem_id {
        check_id(what, p)?;
    }
    check_ai_text(what, &s.design_hash, 64)?;
    if let Some(r) = &s.run_ref {
        check_ai_text(what, r, 64)?;
    }
    check_ai_text(what, &s.output, 256 * 1024)?;
    serde_json::from_str::<serde_json::Value>(&s.output)
        .map_err(|_| invalid(format!("{what}: output")))?;
    check_time(what, s.created_at)?;
    if !(1..=1000).contains(&s.prompt_version)
        || s.input_tokens < 0
        || s.output_tokens < 0
        || s.threads.len() > 3
    {
        return Err(invalid(format!("{what}: numbers")));
    }
    for th in &s.threads {
        if !(0..=2).contains(&th.question) || th.turns.len() > 6 {
            return Err(invalid(format!("{what}: thread")));
        }
        for t in &th.turns {
            check_ai_turn(what, t)?;
        }
    }
    Ok(())
}

fn check_ai_interview(s: &ka_store::AiInterviewRec) -> Result<()> {
    let what = "ai interview";
    check_id(what, &s.problem_id)?;
    check_ai_model(what, &s.provider, &s.model, &s.lang)?;
    check_time(what, s.started_at)?;
    if let Some(t) = s.ended_at {
        check_time(what, t)?;
    }
    check_id(what, &s.phase)?;
    if s.paused_ms < 0 || s.input_tokens < 0 || s.output_tokens < 0 || s.turns.len() > 81 {
        return Err(invalid(format!("{what}: numbers")));
    }
    check_ai_text(what, &s.pauses, 64 * 1024)?;
    serde_json::from_str::<Vec<[i64; 2]>>(&s.pauses)
        .map_err(|_| invalid(format!("{what}: pauses")))?;
    if let Some(d) = &s.debrief {
        check_ai_text(what, d, 256 * 1024)?;
        serde_json::from_str::<serde_json::Value>(d)
            .map_err(|_| invalid(format!("{what}: debrief")))?;
    }
    for t in &s.turns {
        check_ai_turn(what, t)?;
    }
    Ok(())
}

/// Read and check a file (no database access).
fn read_export(path: &Path, registry: &ka_core::Registry) -> Result<ExportFile> {
    let file = std::fs::File::open(path)?;
    let too_large = || {
        AppError::new(
            AppErrorCode::ImportTooLarge,
            format!(
                "the file is larger than {} MB",
                IMPORT_MAX_BYTES / 1024 / 1024
            ),
        )
    };
    if file.metadata()?.len() > IMPORT_MAX_BYTES {
        return Err(too_large());
    }
    let mut bytes = Vec::new();
    file.take(IMPORT_MAX_BYTES + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > IMPORT_MAX_BYTES {
        return Err(too_large());
    }
    let f: ExportFile = serde_json::from_slice(&bytes)
        .map_err(|e| invalid(format!("not a KataBox Arch export: {e}")))?;
    validate(&f, registry)?;
    Ok(f)
}

/// A file read by `import_preview`, waiting for `import_apply`.
#[derive(Debug)]
pub(crate) struct PendingImport {
    id: u32,
    data: ExportData,
}

impl App {
    /// Write every exportable record to `path` atomically (a temp file, then a rename).
    pub async fn export_to(&self, path: &Path) -> Result<TransferCounts> {
        let data = self.user.export_all(exportable_setting).await?;
        let c = counts(&data);
        let file = ExportFile {
            format: EXPORT_FORMAT.into(),
            exported_at: crate::now_ms(),
            app_version: env!("CARGO_PKG_VERSION").into(),
            data,
        };
        let json = serde_json::to_vec_pretty(&file)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let mut tmp = path.as_os_str().to_owned();
        tmp.push(".tmp");
        let tmp = std::path::PathBuf::from(tmp);
        std::fs::write(&tmp, json)?;
        std::fs::rename(&tmp, path).inspect_err(|_| {
            let _ = std::fs::remove_file(&tmp);
        })?;
        Ok(c)
    }

    /// Read and validate `path`, keep it pending, and say what it would import.
    pub async fn import_preview_from(&self, path: &Path) -> Result<ImportPreview> {
        let file = read_export(path, &self.registry)?;
        let conflicts = self.user.import_conflicts(&file.data).await?;
        let counts = counts(&file.data);
        let mut pending = self
            .pending_import
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let id = pending.as_ref().map_or(1, |p| p.id.wrapping_add(1).max(1));
        *pending = Some(PendingImport {
            id,
            data: file.data,
        });
        Ok(ImportPreview {
            id,
            counts,
            conflicts: u32::try_from(conflicts).unwrap_or(u32::MAX),
            exported_at: file.exported_at,
            app_version: file.app_version,
        })
    }

    /// Merge the pending import `id` (from `import_preview_from`).
    pub async fn import_apply(&self, id: u32) -> Result<ImportResult> {
        let data = {
            let mut pending = self
                .pending_import
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            match pending.take() {
                Some(p) if p.id == id => p.data,
                other => {
                    *pending = other;
                    return Err(AppError::new(
                        AppErrorCode::NotFound,
                        "no such pending import",
                    ));
                }
            }
        };
        let stats = self.user.import_merge(&data).await?;
        let n = |v: u64| u32::try_from(v).unwrap_or(u32::MAX);
        let mut r = ImportResult::default();
        for s in stats.values() {
            r.added += n(s.added);
            r.updated += n(s.updated);
            r.unchanged += n(s.unchanged);
        }
        Ok(r)
    }

    pub fn import_cancel(&self, id: u32) {
        let mut pending = self
            .pending_import
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if pending.as_ref().is_some_and(|p| p.id == id) {
            *pending = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::temp_dir;
    use crate::{AppPaths, kbarch};
    use serde_json::{Value, json};

    async fn app(dir: &Path) -> App {
        App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: None,
            packs_dir: None,
        })
        .await
        .unwrap()
    }

    fn design_text() -> String {
        let reg = ka_core::registry();
        String::from_utf8(kbarch::to_bytes(&crate::kbarch::tests::sample(), &reg).unwrap()).unwrap()
    }

    fn file_with(data: Value) -> Value {
        json!({ "format": EXPORT_FORMAT, "exported_at": 1_795_334_709_000_i64, "app_version": "0.2.1", "data": data })
    }

    #[test]
    fn setting_allow_list() {
        for k in [
            "theme",
            "ui_lang",
            "canvas.view",
            "sandbox.duration",
            "paths.active",
        ] {
            assert!(exportable_setting(k), "{k}");
        }
        for k in [
            "window.bounds",
            "dev.lessonRecorder",
            "backup.folder",
            "backup.last",
            "anything",
        ] {
            assert!(!exportable_setting(k), "{k}");
        }
    }

    #[tokio::test]
    async fn export_and_import_round_trip_between_two_installs() {
        let (da, db) = (temp_dir("xfer-app-a"), temp_dir("xfer-app-b"));
        let a = app(&da).await;
        a.user
            .record_submission(&ka_store::NewSubmission {
                problem_id: "url-shortener".into(),
                design: design_text(),
                verdict: "accepted".into(),
                score: 88,
                correctness: 70,
                cost_score: 10,
                latency_score: 8,
                cost_usd: 900.0,
                p95_ms: 40.0,
                p99_ms: 70.0,
                error_rate: 0.0,
                results: "{\"tests\":[]}".into(),
                solved: true,
                local_day: "2026-11-28".into(),
            })
            .await
            .unwrap();
        a.set_setting("theme", &json!("ink")).await.unwrap();
        a.set_setting("dev.lessonRecorder", &json!(true))
            .await
            .unwrap();
        a.set_internal_setting("window.bounds", &json!({"x": 1}))
            .await
            .unwrap();
        let path = da.join("progress.kbarch.json");
        let c = a.export_to(&path).await.unwrap();
        assert_eq!((c.submissions, c.problems, c.settings), (1, 1, 1));
        let text = std::fs::read_to_string(&path).unwrap();
        assert!(
            text.contains(EXPORT_FORMAT)
                && !text.contains("window.bounds")
                && !text.contains("lessonRecorder")
        );

        let b = app(&db).await;
        let p = b.import_preview_from(&path).await.unwrap();
        assert_eq!((p.counts.submissions, p.conflicts), (1, 0));
        assert_eq!(
            b.import_apply(p.id + 7).await.unwrap_err().code,
            AppErrorCode::NotFound
        );
        let r = b.import_apply(p.id).await.unwrap();
        assert!(r.added >= 3, "{r:?}");
        assert_eq!(b.get_setting("theme").await.unwrap(), Some(json!("ink")));
        assert_eq!(b.user.problem_statuses().await.unwrap()[0].status, "solved");
        // Once applied, the import is gone.
        assert_eq!(
            b.import_apply(p.id).await.unwrap_err().code,
            AppErrorCode::NotFound
        );
        // Again: nothing new.
        let p2 = b.import_preview_from(&path).await.unwrap();
        assert!(p2.conflicts >= 2);
        let r2 = b.import_apply(p2.id).await.unwrap();
        assert_eq!((r2.added, r2.updated), (0, 0));
    }

    /// A twist's id has a `~`: before 1.1 an export with one could not be read back.
    #[tokio::test]
    async fn a_twist_and_the_answers_to_a_reviewer_travel_too() {
        use ka_store::ReviewAnswer as A;
        let (da, db) = (temp_dir("xfer-twist-a"), temp_dir("xfer-twist-b"));
        let a = app(&da).await;
        a.user
            .set_review_answer("pastebin~viral", &"a".repeat(64), "off:lb", Some(A::Risk))
            .await
            .unwrap();
        a.user
            .set_review_answer("pastebin", "", "ask:expired", Some(A::Read))
            .await
            .unwrap();
        let path = da.join("progress.kbarch.json");
        assert_eq!(a.export_to(&path).await.unwrap().review_answers, 2);
        let b = app(&db).await;
        let p = b.import_preview_from(&path).await.unwrap();
        assert_eq!(p.counts.review_answers, 2);
        b.import_apply(p.id).await.unwrap();
        let got = b
            .user
            .review_answers("pastebin~viral", &"a".repeat(64))
            .await
            .unwrap();
        assert_eq!(
            (got[0].question.as_str(), got[0].answer),
            ("off:lb", A::Risk)
        );
    }

    #[tokio::test]
    async fn older_exports_still_import() {
        let dir = temp_dir("xfer-older");
        let a = app(&dir).await;
        for format in &IMPORT_FORMATS[..3] {
            let mut v = file_with(
                json!({"reads": [{"kind": "guide", "id": "cache", "at": 1_790_000_000_000_i64}]}),
            );
            v["format"] = json!(format);
            let p = dir.join("older.kbarch.json");
            std::fs::write(&p, serde_json::to_vec(&v).unwrap()).unwrap();
            let seen = a.import_preview_from(&p).await.unwrap();
            assert_eq!(
                (seen.counts.reads, seen.counts.learning),
                (1, 0),
                "{format}"
            );
            a.import_apply(seen.id).await.unwrap();
        }
        assert_eq!(a.user.reads("guide").await.unwrap(), ["cache"]);
    }

    fn ai_response_json(provider: &str, lang: &str, output: &str) -> Value {
        json!({
            "cache_key": "a".repeat(64), "feature": "review", "problem_id": "url-shortener",
            "design_hash": "h", "run_ref": null, "provider": provider, "model": "m",
            "prompt_version": 1, "lang": lang, "output": output, "input_tokens": 1,
            "output_tokens": 1, "created_at": 1, "threads": []
        })
    }

    #[tokio::test]
    async fn bad_files_are_refused_and_import_nothing() {
        let dir = temp_dir("xfer-bad");
        let a = app(&dir).await;
        let cases: Vec<(&str, Value, AppErrorCode)> = vec![
            (
                "other",
                json!({"format": "katabox-export/v2", "exported_at": 1, "app_version": "1", "data": {}}),
                AppErrorCode::ImportInvalid,
            ),
            (
                "newer",
                json!({"format": "katabox-arch-export/v5", "exported_at": 1, "app_version": "9", "data": {}}),
                AppErrorCode::ImportNewerFormat,
            ),
            (
                "lesson step",
                file_with(
                    json!({"learning": [{"kind": "lesson", "id": "caching", "step": -1, "reached": 0, "done_at": null, "best": null, "updated_at": 1}]}),
                ),
                AppErrorCode::ImportInvalid,
            ),
            (
                "lesson kind",
                file_with(
                    json!({"learning": [{"kind": "sum", "id": "caching", "step": 0, "reached": 0, "done_at": null, "best": null, "updated_at": 1}]}),
                ),
                AppErrorCode::ImportInvalid,
            ),
            (
                "answer",
                file_with(
                    json!({"review_answers": [{"problem_id": "p", "design": "", "question": "ask:x", "answer": "maybe", "updated_at": 1}]}),
                ),
                AppErrorCode::ImportInvalid,
            ),
            (
                "answer design",
                file_with(
                    json!({"review_answers": [{"problem_id": "p", "design": "x", "question": "off:lb", "answer": "risk", "updated_at": 1}]}),
                ),
                AppErrorCode::ImportInvalid,
            ),
            (
                "ai provider",
                file_with(json!({"ai_responses": [ai_response_json("evil", "en", "{}")]})),
                AppErrorCode::ImportInvalid,
            ),
            (
                "ai lang",
                file_with(json!({"ai_responses": [ai_response_json("anthropic", "xx", "{}")]})),
                AppErrorCode::ImportInvalid,
            ),
            (
                "ai output",
                file_with(
                    json!({"ai_responses": [ai_response_json("anthropic", "en", "not json")]}),
                ),
                AppErrorCode::ImportInvalid,
            ),
            (
                "unknown field",
                file_with(json!({"extra": []})),
                AppErrorCode::ImportInvalid,
            ),
            (
                "top-level extra",
                {
                    let mut v = file_with(json!({}));
                    v["x"] = json!(1);
                    v
                },
                AppErrorCode::ImportInvalid,
            ),
            (
                "setting",
                file_with(
                    json!({"settings": [{"key": "window.bounds", "value": 1, "updated_at": 1}]}),
                ),
                AppErrorCode::ImportInvalid,
            ),
            (
                "tier",
                file_with(json!({"hints": [{"problem_id": "x", "tier": 9, "at": 1}]})),
                AppErrorCode::ImportInvalid,
            ),
            (
                "day",
                file_with(json!({"activity_days": ["29/11/2026"]})),
                AppErrorCode::ImportInvalid,
            ),
            (
                "kind",
                file_with(json!({"reads": [{"kind": "evil", "id": "x", "at": 1}]})),
                AppErrorCode::ImportInvalid,
            ),
            (
                "id",
                file_with(json!({"runs": [{"problem_id": "../../x", "at": 1}]})),
                AppErrorCode::ImportInvalid,
            ),
            (
                "design",
                file_with(
                    json!({"drafts": [{"problem_id": "x", "design": "{\"nope\":1}", "updated_at": 1}]}),
                ),
                AppErrorCode::ImportInvalid,
            ),
            (
                "time",
                file_with(json!({"runs": [{"problem_id": "x", "at": -5}]})),
                AppErrorCode::ImportInvalid,
            ),
        ];
        for (name, v, code) in cases {
            let p = dir.join(format!("{}.kbarch.json", name.replace(' ', "-")));
            std::fs::write(&p, serde_json::to_vec(&v).unwrap()).unwrap();
            let e = a.import_preview_from(&p).await.unwrap_err();
            assert_eq!(e.code, code, "{name}: {}", e.message);
        }
        // Over the size cap.
        let big = dir.join("big.kbarch.json");
        let f = std::fs::File::create(&big).unwrap();
        f.set_len(IMPORT_MAX_BYTES + 1).unwrap();
        assert_eq!(
            a.import_preview_from(&big).await.unwrap_err().code,
            AppErrorCode::ImportTooLarge
        );
        // Nothing was written.
        assert!(a.user.export_all(|_| true).await.unwrap().runs.is_empty());
    }
}
