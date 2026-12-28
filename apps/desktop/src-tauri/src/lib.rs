//! The Tauri shell: typed commands that forward to `ka_app::App`, Rust-side file
//! dialogs, the window title, the unsaved-changes close guard and window memory. No
//! business logic lives here (CLAUDE.md).
//!
//! Window config notes (tauri.conf.json can't hold comments):
//! - `visible: false`: the window is placed from the saved bounds, then shown
//!   (`window_state`).
//! - `dragDropEnabled: false`: on Windows, Tauri's window-level file-drop handler is on by
//!   default and swallows HTML5 drag events, so dragging a component from the library onto
//!   the canvas would silently do nothing. Dropping a `.kbarch` file onto the window to
//!   open it would need this revisited (backlog).

// The one place the app calls COM (WebView2's PrintToPdf, M7b.3 / review A8): `unsafe` is
// allowed in this module only, each block with its SAFETY note. Flagged for sign-off.
#[allow(unsafe_code)]
mod pdf;
// I5: opening a `katabox://` link calls ShellExecuteW: `unsafe` in this module only, with its
// SAFETY note.
// Maintainer sign-off: I5 `opener` `unsafe` (ShellExecuteW) approved by @kaspal on 2026-11-29.
#[allow(unsafe_code)]
mod opener;
mod window_state;

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};

use ka_app::guide::{GuidePage, GuideSummary};
use ka_app::live::FrameSink;
use ka_app::packs::{PackInfo, PackPreview};
use ka_app::patterns::{PatternPage, PatternSummary};
use ka_app::problems::{ProblemBrief, ProblemSummary, Progress, SubmitResult};
use ka_app::samples::{Sample, SampleSummary};
use ka_app::{
    App, AppError, AppErrorCode, AppInfo, AppPaths, OpenedDesign, ProblemTest, RecentEntry,
    RunControl, RunInfo, RunRequest, SandboxPreset,
};
use ka_core::{Design, DesignIssue, Registry};
use serde_json::Value;
use tauri::ipc::{Channel, InvokeResponseBody, JavaScriptChannelId};
use tauri::{Emitter, Manager, State, Webview, WebviewWindow, WindowEvent};

type Res<T> = Result<T, AppError>;

/// The opened app, or why it could not open (every command then returns that error,
/// and the UI shows it instead of crashing).
struct AppState(Result<App, AppError>);

impl AppState {
    fn app(&self) -> Res<&App> {
        self.0.as_ref().map_err(Clone::clone)
    }
}

/// The close guard: the UI reports unsaved changes; closing a dirty window asks first.
#[derive(Default)]
struct CloseGuard {
    dirty: AtomicBool,
}

/// The event the UI listens for when a close was held back by unsaved changes.
const CLOSE_REQUESTED_EVENT: &str = "close-requested";

/// F6: the event that carries a `katabox-arch://` link opened while the app runs.
#[cfg(not(debug_assertions))]
const OPEN_LINK_EVENT: &str = "open-link";

/// F6: the link the app was started with, until the UI takes it.
struct LaunchLink(std::sync::Mutex<Option<ka_app::links::AppLink>>);

const KBARCH_FILTER: &str = "KataBox Arch design";
const KBARCH_EXTENSIONS: &[&str] = &["kbarch"];
const KBPACK_FILTER: &str = "KataBox Arch problem pack";
const KBPACK_EXTENSIONS: &[&str] = &["kbpack"];

// --- App and settings -----------------------------------------------------------------

#[tauri::command]
#[specta::specta]
async fn app_info(state: State<'_, AppState>) -> Res<AppInfo> {
    Ok(state.app()?.info())
}

/// The component registry and wiring table (fetched once by the UI).
#[tauri::command]
#[specta::specta]
async fn registry(state: State<'_, AppState>) -> Res<Registry> {
    Ok(state.app()?.registry().clone())
}

#[tauri::command]
#[specta::specta]
async fn get_setting(state: State<'_, AppState>, key: String) -> Res<Option<Value>> {
    state.app()?.get_setting(&key).await
}

#[tauri::command]
#[specta::specta]
async fn set_setting(state: State<'_, AppState>, key: String, value: Value) -> Res<()> {
    state.app()?.set_setting(&key, &value).await
}

// --- Files ----------------------------------------------------------------------------

#[tauri::command]
#[specta::specta]
async fn recent_files(state: State<'_, AppState>) -> Res<Vec<RecentEntry>> {
    state.app()?.recent_files().await
}

#[tauri::command]
#[specta::specta]
async fn forget_recent(state: State<'_, AppState>, path: String) -> Res<()> {
    state.app()?.forget_recent(&path).await
}

/// Show the Open dialog and read the picked design. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn open_design_dialog(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<OpenedDesign>> {
    let svc = state.app()?;
    match pick_file(app, None).await? {
        Some(path) => Ok(Some(svc.open_picked(&path).await?)),
        None => Ok(None),
    }
}

/// Open a design from the recent-files list.
#[tauri::command]
#[specta::specta]
async fn open_recent(state: State<'_, AppState>, path: String) -> Res<OpenedDesign> {
    state.app()?.open_recent(&path).await
}

/// Save to a path opened or saved earlier this session. Returns the path written.
#[tauri::command]
#[specta::specta]
async fn save_design(state: State<'_, AppState>, path: String, design: Design) -> Res<String> {
    state.app()?.save_known(&path, &design).await
}

/// Show the Save As dialog (suggesting `suggested_name`) and save. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn save_design_as(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    design: Design,
    suggested_name: String,
) -> Res<Option<String>> {
    let svc = state.app()?;
    match pick_file(app, Some(suggested_name)).await? {
        Some(path) => Ok(Some(svc.save_picked(path, &design).await?)),
        None => Ok(None),
    }
}

#[tauri::command]
#[specta::specta]
async fn validate_design(state: State<'_, AppState>, design: Design) -> Res<Vec<DesignIssue>> {
    Ok(state.app()?.validate(&design))
}

/// KataBox practice related to an Arch page (M6.7): titles only.
#[tauri::command]
#[specta::specta]
async fn katabox_links(
    state: State<'_, AppState>,
    target: String,
) -> Res<Vec<ka_core::crosslinks::KataboxLink>> {
    state.app()?.katabox_links(&target).await
}

// --- docker-compose import (M7b.1) -------------------------------------------------------

/// Show the Open dialog for a docker-compose file and import it as a new, unsaved design
/// (capped at 1 MiB, so it's read here). `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn import_compose_dialog(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<ka_app::compose::ComposeImport>> {
    let svc = state.app()?;
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("docker-compose", &["yml", "yaml"])
            .blocking_pick_file()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(path) = picked else {
        return Ok(None);
    };
    let path = path
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    svc.import_compose(&path).map(Some)
}

// --- Mermaid export (M6.6) ---------------------------------------------------------------

/// A design as Mermaid text (for Copy). `names`: kind, protocol and group names in the
/// user's language.
#[tauri::command]
#[specta::specta]
fn mermaid_text(design: Design, names: std::collections::BTreeMap<String, String>) -> String {
    ka_core::mermaid::to_mermaid(&design, &names)
}

/// M13 share links: the design as canonical `.kbarch` JSON (the same checks and serializer
/// as Save). The UI compresses it into the link; nothing leaves the machine here.
#[tauri::command]
#[specta::specta]
fn share_payload(state: State<'_, AppState>, design: Design) -> Res<String> {
    let app = state.app()?;
    let bytes = ka_app::kbarch::to_bytes(&design, app.registry())?;
    String::from_utf8(bytes).map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
}

/// Show the Save dialog and write the design as a `.mmd` file. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn save_mermaid(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    design: Design,
    names: std::collections::BTreeMap<String, String>,
    suggested_name: String,
) -> Res<Option<String>> {
    let svc = state.app()?;
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("Mermaid", &["mmd"])
            .set_file_name(suggested_name)
            .blocking_save_file()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(path) = picked else {
        return Ok(None);
    };
    let path = path
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    Ok(Some(svc.export_mermaid(path, &design, &names)?))
}

/// Show the Save dialog and write an export the UI rendered (M7.3, M7b.2/3): the bytes come
/// as a raw request body (no JSON array), the format and suggested name in the `ka-format`
/// and `ka-name` headers. Not typed by specta: `lib/api.ts` calls it by hand. `None` when
/// cancelled.
#[tauri::command]
async fn save_export(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Res<Option<String>> {
    let svc = state.app()?;
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err(AppError::new(
            AppErrorCode::InvalidInput,
            "an export needs a raw body",
        ));
    };
    if data.len() > ka_app::MAX_EXPORT_BYTES {
        return Err(AppError::new(
            AppErrorCode::FileTooLarge,
            "export too large",
        ));
    }
    let header = |k: &str| {
        request
            .headers()
            .get(k)
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned)
    };
    let format = header("ka-format")
        .and_then(|f| ka_app::ExportFormat::from_id(&f))
        .ok_or_else(|| AppError::new(AppErrorCode::InvalidInput, "unknown export format"))?;
    let suggested_name = header("ka-name")
        .map(|n| ka_app::percent_decode(&n))
        .unwrap_or_else(|| format!("export.{}", format.extension()));
    let data = data.clone();
    use tauri_plugin_dialog::DialogExt;
    let (name, ext) = (format.filter_name(), format.extension());
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter(name, &[ext])
            .set_file_name(suggested_name)
            .blocking_save_file()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(path) = picked else {
        return Ok(None);
    };
    let path = path
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    Ok(Some(svc.write_export(path, format, &data)?))
}

/// The packed frames of a run for an animated export (M7b.2), as a raw response:
/// `ka_app::frames::pack`. Not typed by specta: `lib/api.ts` calls it by hand.
#[tauri::command]
async fn run_frames(
    state: State<'_, AppState>,
    request: ka_app::frames::FramesRequest,
) -> Res<tauri::ipc::Response> {
    let bytes = state.app()?.run_frames(request).await?;
    Ok(tauri::ipc::Response::new(bytes))
}

// --- Problem packs (M6.4) ---------------------------------------------------------------

/// Show the Open dialog for a `.kbpack`, then open and check it (nothing is installed
/// yet). `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn preview_pack(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<PackPreview>> {
    let svc = state.app()?;
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter(KBPACK_FILTER, KBPACK_EXTENSIONS)
            .blocking_pick_file()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(path) = picked else {
        return Ok(None);
    };
    let path = path
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    Ok(Some(svc.preview_pack(&path).await?))
}

/// Install a previewed pack.
#[tauri::command]
#[specta::specta]
async fn apply_pack(state: State<'_, AppState>, token: u32) -> Res<PackInfo> {
    state.app()?.apply_pack(token).await
}

/// Drop a previewed pack.
#[tauri::command]
#[specta::specta]
async fn cancel_pack(state: State<'_, AppState>, token: u32) -> Res<()> {
    state.app()?.cancel_pack(token);
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn list_packs(state: State<'_, AppState>) -> Res<Vec<PackInfo>> {
    state.app()?.list_packs().await
}

#[tauri::command]
#[specta::specta]
async fn uninstall_pack(state: State<'_, AppState>, id: String) -> Res<()> {
    state.app()?.uninstall_pack(&id).await
}

async fn pick_file(app: tauri::AppHandle, save_as: Option<String>) -> Res<Option<PathBuf>> {
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let dialog = app
            .dialog()
            .file()
            .add_filter(KBARCH_FILTER, KBARCH_EXTENSIONS);
        match save_as {
            Some(name) => dialog.set_file_name(name).blocking_save_file(),
            None => dialog.blocking_pick_file(),
        }
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    picked
        .map(|p| {
            p.into_path()
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
        })
        .transpose()
}

// --- Live runs ------------------------------------------------------------------------

/// Start a live Sandbox run. Frames (binary, `KAF1`) stream to the channel the UI created;
/// they arrive in JavaScript as ArrayBuffers.
#[derive(serde::Deserialize, specta::Type)]
struct StartRun {
    design: Design,
    preset: SandboxPreset,
    /// Run a problem's test instead of the Sandbox preset.
    problem: Option<ProblemTest>,
    /// The traffic a lesson measured this design with (`caching/full`), instead of the preset.
    lesson: Option<String>,
    /// A problem's calm test without one part (ADR 0041), instead of the preset.
    loss: Option<ka_app::asking::LossReplay>,
    speed: f64,
    /// Chaos the user injected (each at the moment it was injected).
    chaos: Vec<ka_core::scenario::ChaosEvent>,
    /// Where playback starts, in simulated seconds.
    start_s: f64,
    /// A8.5: the Sandbox run's length (60, 120 or 300 s); problem tests keep theirs.
    duration_s: Option<f64>,
    /// A `Channel` from `@tauri-apps/api/core`, serialized as its id.
    #[specta(type = String)]
    on_frame: JavaScriptChannelId,
}

/// Sends frames over a Tauri channel as raw bytes (never JSON per packet).
struct ChannelSink(Channel<InvokeResponseBody>);

impl FrameSink for ChannelSink {
    fn send(&mut self, frame: Vec<u8>) -> bool {
        self.0.send(InvokeResponseBody::Raw(frame)).is_ok()
    }
}

#[tauri::command]
#[specta::specta]
async fn start_run(
    webview: Webview,
    state: State<'_, AppState>,
    request: StartRun,
) -> Res<RunInfo> {
    let sink = ChannelSink(request.on_frame.channel_on(webview));
    let app = state.app()?;
    if let Some(p) = &request.problem {
        app.record_problem_run(&p.problem_id).await?;
    }
    app.start_run(
        &request.design,
        RunRequest {
            preset: request.preset,
            problem: request.problem,
            lesson: request.lesson,
            loss: request.loss,
            speed: request.speed,
            chaos: request.chaos,
            start_s: request.start_s,
            duration_s: request.duration_s,
        },
        sink,
    )
    .await
}

#[tauri::command]
#[specta::specta]
async fn control_run(state: State<'_, AppState>, run_id: u32, control: RunControl) -> Res<()> {
    state.app()?.control_run(run_id, control)
}

#[tauri::command]
#[specta::specta]
async fn run_result(state: State<'_, AppState>, run_id: u32) -> Res<Option<ka_sim::RunResult>> {
    state.app()?.run_result(run_id)
}

/// How much traffic the design holds before it fails, and what fails first (a few seconds of
/// simulation, off the async runtime).
#[tauri::command]
#[specta::specta]
async fn find_breaking_point(
    state: State<'_, AppState>,
    design: Design,
) -> Res<ka_sim::BreakingPoint> {
    let registry = state.app()?.registry().clone();
    tauri::async_runtime::spawn_blocking(move || ka_app::breaking_point(&design, &registry))
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
}

// --- Problems -------------------------------------------------------------------------

#[tauri::command]
#[specta::specta]
async fn list_problems(state: State<'_, AppState>) -> Res<Vec<ProblemSummary>> {
    state.app()?.list_problems().await
}

/// The Component Guide index: every entry's one-liner and read mark.
#[tauri::command]
#[specta::specta]
async fn list_guide(state: State<'_, AppState>) -> Res<Vec<GuideSummary>> {
    state.app()?.list_guide().await
}

/// One Guide entry.
#[tauri::command]
#[specta::specta]
async fn guide_page(state: State<'_, AppState>, kind: ka_core::ComponentKind) -> Res<GuidePage> {
    state.app()?.guide_page(kind).await
}

/// Mark a Guide entry read (or unread).
#[tauri::command]
#[specta::specta]
async fn set_guide_read(
    state: State<'_, AppState>,
    kind: ka_core::ComponentKind,
    read: bool,
) -> Res<()> {
    state.app()?.set_guide_read(kind, read).await
}

/// The "Which one do I need?" decision guides, in order.
#[tauri::command]
#[specta::specta]
async fn decide_flows(state: State<'_, AppState>) -> Res<Vec<ka_core::decide::DecideFlow>> {
    state.app()?.decide_flows().await
}

/// Every lesson, practice task and blueprint by name (ADR 0040).
#[tauri::command]
#[specta::specta]
async fn lesson_index(state: State<'_, AppState>) -> Res<ka_core::lessons::LessonIndex> {
    state.app()?.lesson_index().await
}

/// The small pictures of a module's lessons, of all `modules`, or of `fix`, `weak`, `finish`, `grow`.
#[tauri::command]
#[specta::specta]
async fn lesson_covers(
    state: State<'_, AppState>,
    list: String,
) -> Res<Vec<ka_core::lessons::Cover>> {
    state.app()?.lesson_covers(&list).await
}

/// One lesson with its scene, quiz and cheat sheet.
#[tauri::command]
#[specta::specta]
async fn lesson(state: State<'_, AppState>, id: String) -> Res<ka_core::lessons::Lesson> {
    state.app()?.lesson(&id).await
}

/// One practice task.
#[tauri::command]
#[specta::specta]
async fn lesson_task(state: State<'_, AppState>, id: String) -> Res<ka_core::lessons::Task> {
    state.app()?.lesson_task(&id).await
}

/// One system at five sizes.
#[tauri::command]
#[specta::specta]
async fn blueprint(state: State<'_, AppState>, id: String) -> Res<ka_core::lessons::Blueprint> {
    state.app()?.blueprint(&id).await
}

/// How far every opened lesson, practice task and system is, the last one first.
#[tauri::command]
#[specta::specta]
async fn learning(state: State<'_, AppState>) -> Res<Vec<ka_store::LearnMark>> {
    state.app()?.learning().await
}

/// Remember where a lesson, task or system is, and whether it was finished.
#[tauri::command]
#[specta::specta]
async fn mark_learning(
    state: State<'_, AppState>,
    kind: ka_store::LearnKind,
    id: String,
    step: u32,
    done: bool,
    right: Option<u32>,
) -> Res<ka_store::LearnMark> {
    let app = state.app()?;
    app.mark_learning(kind, &id, step, done, right).await
}

/// The glossary.
#[tauri::command]
#[specta::specta]
async fn glossary(state: State<'_, AppState>) -> Res<Vec<ka_core::decide::GlossaryTerm>> {
    state.app()?.glossary().await
}

/// The numbers cheat sheet (M5.1).
#[tauri::command]
#[specta::specta]
async fn numbers(state: State<'_, AppState>) -> Res<Vec<ka_core::numbers::NumberFigure>> {
    state.app()?.numbers().await
}

/// Estimation drills (all, or one problem's), without their answers.
#[tauri::command]
#[specta::specta]
async fn drills(
    state: State<'_, AppState>,
    problem_id: Option<String>,
) -> Res<Vec<ka_core::estimate::Drill>> {
    state.app()?.drills(problem_id.as_deref()).await
}

/// Check an estimate: the verdict, the answer and the worked solution (recorded).
#[tauri::command]
#[specta::specta]
async fn check_estimate(
    state: State<'_, AppState>,
    problem_id: String,
    drill_id: String,
    answer: f64,
) -> Res<ka_core::estimate::EstimateCheck> {
    state
        .app()?
        .check_estimate(&problem_id, &drill_id, answer)
        .await
}

/// The estimation drills answered so far.
#[tauri::command]
#[specta::specta]
async fn estimate_statuses(state: State<'_, AppState>) -> Res<Vec<ka_store::EstimateStatus>> {
    state.app()?.estimate_statuses().await
}

/// The Find-the-flaw drills (each opens as the problem `flaw--<id>`).
#[tauri::command]
#[specta::specta]
async fn list_flaws(state: State<'_, AppState>) -> Res<Vec<ka_core::flaw::FlawSummary>> {
    state.app()?.list_flaws().await
}

/// 1.1: what a drill's "Which one?" shows first, and what happens without a part.
#[tauri::command]
#[specta::specta]
async fn flaw_which(state: State<'_, AppState>, id: String) -> Res<ka_app::practice::FlawWhich> {
    state.app()?.flaw_which(&id).await
}

#[tauri::command]
#[specta::specta]
async fn flaw_switch_off(
    state: State<'_, AppState>,
    id: String,
    part: String,
) -> Res<ka_app::practice::FlawOff> {
    state.app()?.flaw_switch_off(&id, &part).await
}

/// The outage replays (M10), each marked fixed or not.
#[tauri::command]
#[specta::specta]
async fn list_outages(state: State<'_, AppState>) -> Res<Vec<ka_core::outage::OutageSummary>> {
    state.app()?.list_outages().await
}

/// A replay's "Watch it happen": what happened, the lesson and the walkthrough.
#[tauri::command]
#[specta::specta]
async fn outage_story(state: State<'_, AppState>, id: String) -> Res<ka_app::outages::OutageStory> {
    state.app()?.outage_story(&id).await
}

/// The learning paths with each item's progress (M5.4).
#[tauri::command]
#[specta::specta]
async fn learning_paths(state: State<'_, AppState>) -> Res<Vec<ka_core::paths::PathView>> {
    state.app()?.paths().await
}

/// A lesson (sample) was played to its last step.
#[tauri::command]
#[specta::specta]
async fn set_sample_played(state: State<'_, AppState>, id: String) -> Res<()> {
    state.app()?.set_sample_played(&id).await
}

/// A concept card was played to its end (a learning-path item).
#[tauri::command]
#[specta::specta]
async fn set_concept_played(state: State<'_, AppState>, kind: ka_core::ComponentKind) -> Res<()> {
    state.app()?.set_concept_played(kind).await
}

/// A Guide entry's or pattern's quiz (`guide:<kind>` / `pattern:<id>`), without answers.
#[tauri::command]
#[specta::specta]
async fn quiz(state: State<'_, AppState>, page: String) -> Res<Vec<ka_core::quiz::QuizItem>> {
    state.app()?.quiz(&page).await
}

/// Answer a quiz question; `today` is the user's local date (`YYYY-MM-DD`).
#[tauri::command]
#[specta::specta]
async fn answer_quiz(
    state: State<'_, AppState>,
    question_id: String,
    choice: u32,
    today: String,
) -> Res<ka_core::quiz::QuizResult> {
    state.app()?.answer_quiz(&question_id, choice, &today).await
}

/// The questions due for review today (at most 10), in review order.
#[tauri::command]
#[specta::specta]
async fn reviews_due(
    state: State<'_, AppState>,
    today: String,
) -> Res<Vec<ka_core::quiz::QuizItem>> {
    state.app()?.reviews_due(&today, 10).await
}

/// F1: the re-solve queue on the user's local day (`tz_offset_min` as JavaScript gives it).
#[tauri::command]
#[specta::specta]
async fn resolve_queue(
    state: State<'_, AppState>,
    today: String,
    tz_offset_min: i32,
) -> Res<ka_app::resolve::ResolveQueue> {
    state.app()?.resolve_queue(&today, tz_offset_min).await
}

/// F1: a solved problem's best design, to start a twist re-solve from (None if none reads).
#[tauri::command]
#[specta::specta]
async fn resolve_design(
    state: State<'_, AppState>,
    problem_id: String,
) -> Res<Option<ka_core::Design>> {
    state.app()?.resolve_design(&problem_id).await
}

/// F3: today's daily kata (the user's local date and `getTimezoneOffset`), with what is done;
/// a kata found done is kept for the streak (ADR 0029).
#[tauri::command]
#[specta::specta]
async fn daily_kata(
    state: State<'_, AppState>,
    today: String,
    tz_offset_min: i32,
) -> Res<ka_app::daily::DailyKata> {
    state.app()?.daily_kata(&today, tz_offset_min).await
}

/// F3: keep a timed kata's clock for a done day (the first time, or a faster one).
#[tauri::command]
#[specta::specta]
async fn daily_time(state: State<'_, AppState>, today: String, seconds: u32) -> Res<()> {
    state.app()?.daily_time(&today, seconds).await
}

/// F4: a `.kbarch` file dropped on the window, by its name and text (never a path); it
/// opens unsaved (ADR 0030).
#[tauri::command]
#[specta::specta]
async fn open_dropped(
    state: State<'_, AppState>,
    name: String,
    text: String,
) -> Res<ka_core::Design> {
    state.app()?.open_dropped(&name, &text)
}

/// F6: the `katabox-arch://` link the app was started with, once (ADR 0032).
#[tauri::command]
#[specta::specta]
async fn take_launch_link(link: State<'_, LaunchLink>) -> Res<Option<ka_app::links::AppLink>> {
    Ok(link.0.lock().map(|mut l| l.take()).unwrap_or(None))
}

/// F2: each request type's sample path in the run the editor would play, with each hop's
/// latency (ADR 0028).
#[tauri::command]
#[specta::specta]
async fn request_sequence(
    state: State<'_, AppState>,
    source: ka_app::sequence::SequenceSource,
) -> Res<ka_app::sequence::RequestSequence> {
    state.app()?.request_sequence(source).await
}

/// The pattern library, in order (each with its template for the preview).
#[tauri::command]
#[specta::specta]
async fn list_patterns(state: State<'_, AppState>) -> Res<Vec<PatternSummary>> {
    state.app()?.list_patterns().await
}

/// One pattern: its page and template.
#[tauri::command]
#[specta::specta]
async fn pattern(state: State<'_, AppState>, id: String) -> Res<PatternPage> {
    state.app()?.pattern(&id).await
}

/// Mark a pattern read (or unread).
#[tauri::command]
#[specta::specta]
async fn set_pattern_read(state: State<'_, AppState>, id: String, read: bool) -> Res<()> {
    state.app()?.set_pattern_read(&id, read).await
}

/// A component kind's concept card (null until it has one).
#[tauri::command]
#[specta::specta]
async fn concept(state: State<'_, AppState>, kind: ka_core::ComponentKind) -> Res<Option<Sample>> {
    state.app()?.concept(kind).await
}

/// The sample gallery, in order (each with its first step's design for the preview).
#[tauri::command]
#[specta::specta]
async fn list_samples(state: State<'_, AppState>) -> Res<Vec<SampleSummary>> {
    state.app()?.list_samples().await
}

/// One sample for the walkthrough player: its steps and design snapshots.
#[tauri::command]
#[specta::specta]
async fn sample(state: State<'_, AppState>, id: String) -> Res<Sample> {
    state.app()?.sample(&id).await
}

// L0 · Lesson recorder (a developer tool). It writes into the repo's `content/` folder, so
// it exists only in debug builds; a release build answers every call with `dev_only`.

/// The repo's content folder (debug builds only).
fn lesson_content() -> Res<std::path::PathBuf> {
    #[cfg(debug_assertions)]
    {
        Ok(std::path::PathBuf::from(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../content"
        )))
    }
    #[cfg(not(debug_assertions))]
    {
        Err(AppError::new(
            AppErrorCode::DevOnly,
            "the lesson recorder is a development tool",
        ))
    }
}

fn lesson_err(e: String) -> AppError {
    AppError::new(AppErrorCode::LessonInvalid, e)
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Res<T> + Send + 'static) -> Res<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
}

/// Every callout metric of a step's run on this design, measured as `validate --run` does.
#[tauri::command]
#[specta::specta]
async fn lesson_measure(
    state: State<'_, AppState>,
    design: ka_core::Design,
    run: ka_core::story::StepRun,
    problem: Option<String>,
) -> Res<ka_core::lesson::StepMeasure> {
    lesson_content()?;
    let app = state.app()?;
    let def = match &problem {
        Some(id) => Some(app.problem_def(id).await?),
        None => None,
    };
    let registry = app.registry().clone();
    blocking(move || {
        ka_pack::recorder::measure_step(&design, &run, def.as_ref(), &registry).map_err(lesson_err)
    })
    .await
}

/// Write a recorded lesson as `content/samples/<id>/`.
#[tauri::command]
#[specta::specta]
async fn lesson_export(
    state: State<'_, AppState>,
    draft: ka_core::lesson::LessonDraft,
) -> Res<ka_core::lesson::LessonExport> {
    let dir = lesson_content()?;
    let registry = state.app()?.registry().clone();
    blocking(move || ka_pack::recorder::export_lesson(&dir, &draft, &registry).map_err(lesson_err))
        .await
}

/// `validate --run` for one written lesson: issues, and each callout's written vs measured.
#[tauri::command]
#[specta::specta]
async fn lesson_verify(
    state: State<'_, AppState>,
    id: String,
) -> Res<ka_core::lesson::LessonCheck> {
    let dir = lesson_content()?;
    let registry = state.app()?.registry().clone();
    blocking(move || ka_pack::recorder::verify_lesson(&dir, &id, &registry).map_err(lesson_err))
        .await
}

/// An existing lesson from the content folder, as a draft to edit and export again.
#[tauri::command]
#[specta::specta]
async fn lesson_load(state: State<'_, AppState>, id: String) -> Res<ka_core::lesson::LessonDraft> {
    let dir = lesson_content()?;
    let registry = state.app()?.registry().clone();
    blocking(move || ka_pack::recorder::load_draft(&dir, &id, &registry).map_err(lesson_err)).await
}

/// A problem's brief: hidden tests by name only, hints up to the unlocked tier.
#[tauri::command]
#[specta::specta]
async fn problem_brief(state: State<'_, AppState>, id: String) -> Res<ProblemBrief> {
    state.app()?.problem_brief(&id).await
}

#[tauri::command]
#[specta::specta]
async fn unlock_hint(state: State<'_, AppState>, id: String, tier: i64) -> Res<()> {
    state.app()?.unlock_hint(&id, tier).await
}

#[tauri::command]
#[specta::specta]
async fn save_draft(state: State<'_, AppState>, id: String, design: Design) -> Res<()> {
    state.app()?.save_draft(&id, &design).await
}

/// Judge the design on every test of the problem (off the async runtime), then record it.
/// `local_day` is the user's date (`YYYY-MM-DD`), for the streak.
#[tauri::command]
#[specta::specta]
async fn submit_design(
    state: State<'_, AppState>,
    id: String,
    design: Design,
    local_day: String,
) -> Res<SubmitResult> {
    let app = state.app()?;
    let (problem, ref_cost) = app.problem_for_judging(&id).await?;
    let registry = app.registry().clone();
    let judged = design.clone();
    let judgement = tauri::async_runtime::spawn_blocking(move || {
        ka_app::problems::judge_design(&problem, &judged, &registry, ref_cost)
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    app.record_submission(&design, judgement, &local_day).await
}

/// I5: open a page's KataBox link in KataBox (`katabox://`, option A of the cross-links
/// proposal). The URL is built in Rust from the content's snapshot; the system opener starts
/// KataBox if it's installed, else the answer is `katabox_missing` (`open_unsupported` off Windows).
#[tauri::command]
#[specta::specta]
async fn open_in_katabox(
    state: State<'_, AppState>,
    target: String,
    kind: ka_core::crosslinks::KataboxKind,
    id: String,
) -> Res<()> {
    let url = state.app()?.katabox_url(&target, kind, &id).await?;
    opener::open_url(&url)
}

/// I6: the badges, earned from what the user has done (nothing stored, nothing sent).
#[tauri::command]
#[specta::specta]
async fn badges(state: State<'_, AppState>) -> Res<Vec<ka_core::badges::Badge>> {
    state.app()?.badges().await
}

// --- Settings → Data and About (U3) ---------------------------------------------------

const PROGRESS_FILTER: &str = "KataBox Arch progress";
const PROGRESS_EXTENSIONS: &[&str] = &["json"];

/// A Save (`save`) or Open dialog for a progress file, opened here: the webview has no
/// dialog permission and never names a path.
async fn pick_progress(app: tauri::AppHandle, save: bool) -> Res<Option<PathBuf>> {
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let dialog = app
            .dialog()
            .file()
            .add_filter(PROGRESS_FILTER, PROGRESS_EXTENSIONS);
        if save {
            dialog
                .set_file_name("katabox-arch-progress.kbarch.json")
                .blocking_save_file()
        } else {
            dialog.blocking_pick_file()
        }
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    picked
        .map(|p| {
            p.into_path()
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
        })
        .transpose()
}

/// Settings → Data → Export: a Save dialog, then every exportable record into one file.
/// `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn export_progress(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<ka_app::transfer::TransferCounts>> {
    let svc = state.app()?;
    let Some(path) = pick_progress(app, true).await? else {
        return Ok(None);
    };
    svc.export_to(&path).await.map(Some)
}

/// Settings → Data → Import: an Open dialog; the file is read, checked and kept pending.
/// `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn import_preview(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<ka_app::transfer::ImportPreview>> {
    let svc = state.app()?;
    let Some(path) = pick_progress(app, false).await? else {
        return Ok(None);
    };
    svc.import_preview_from(&path).await.map(Some)
}

/// Merge the pending import (the newer record wins; progress never goes back).
#[tauri::command]
#[specta::specta]
async fn import_apply(state: State<'_, AppState>, id: u32) -> Res<ka_app::transfer::ImportResult> {
    state.app()?.import_apply(id).await
}

#[tauri::command]
#[specta::specta]
async fn import_cancel(state: State<'_, AppState>, id: u32) -> Res<()> {
    state.app()?.import_cancel(id);
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn backup_status(state: State<'_, AppState>) -> Res<ka_app::backup::BackupStatus> {
    state.app()?.backup_status().await
}

#[tauri::command]
#[specta::specta]
async fn set_backup_options(
    state: State<'_, AppState>,
    every_days: u32,
    keep: u32,
) -> Res<ka_app::backup::BackupStatus> {
    state.app()?.set_backup_options(every_days, keep).await
}

#[tauri::command]
#[specta::specta]
async fn backup_now(state: State<'_, AppState>) -> Res<ka_app::backup::BackupStatus> {
    state.app()?.backup_now().await
}

/// Settings → Data: choose the backup folder in a native dialog. `None` (cancelled) leaves it
/// unchanged.
#[tauri::command]
#[specta::specta]
async fn choose_backup_folder(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<ka_app::backup::BackupStatus>> {
    use tauri_plugin_dialog::DialogExt;
    let picked =
        tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
            .await
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(folder) = picked else {
        return Ok(None);
    };
    let folder = folder
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    Ok(Some(state.app()?.set_backup_folder(Some(&folder)).await?))
}

/// Turn automatic backups off (the files already written stay).
#[tauri::command]
#[specta::specta]
async fn clear_backup_folder(state: State<'_, AppState>) -> Res<ka_app::backup::BackupStatus> {
    state.app()?.set_backup_folder(None).await
}

/// Settings → About: version, content counts and the data folder.
#[tauri::command]
#[specta::specta]
async fn about_info(state: State<'_, AppState>) -> Res<ka_app::about::AboutInfo> {
    state.app()?.about().await
}

/// Settings → About → Copy diagnostics (versions and counts; no paths or designs).
#[tauri::command]
#[specta::specta]
async fn diagnostics(state: State<'_, AppState>) -> Res<String> {
    state.app()?.diagnostics().await
}

/// Settings → About → Third-party notices (the bundled text; `None` in development builds).
#[tauri::command]
#[specta::specta]
async fn third_party_notices(app: tauri::AppHandle) -> Res<Option<String>> {
    let path = app
        .path()
        .resolve(
            "THIRD_PARTY_NOTICES.txt",
            tauri::path::BaseDirectory::Resource,
        )
        .map_err(|e| AppError::new(AppErrorCode::Internal, format!("notices resource: {e}")))?;
    tauri::async_runtime::spawn_blocking(move || ka_app::about::third_party_notices(&path))
        .await
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
}

/// U4/U5: the lessons played to their last step.
#[tauri::command]
#[specta::specta]
async fn watched_samples(state: State<'_, AppState>) -> Res<Vec<String>> {
    state.app()?.watched_samples().await
}

/// U1: Progress → History (the newest runs, lessons and interviews).
#[tauri::command]
#[specta::specta]
async fn history(state: State<'_, AppState>) -> Res<ka_app::history::History> {
    state.app()?.history().await
}

/// A8.3: each card's monthly cost on the problem's first test (the run the judged cost comes
/// from), for the results' cost waterfall.
#[tauri::command]
#[specta::specta]
async fn design_costs(
    state: State<'_, AppState>,
    id: String,
    design: Design,
) -> Res<Vec<ka_app::compare::CardCost>> {
    let app = state.app()?;
    let problem = app.costs_problem(&id).await?;
    let registry = app.registry().clone();
    tauri::async_runtime::spawn_blocking(move || {
        ka_app::compare::card_costs(&problem, &design, &registry)
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
}

/// I3: the brief's answers to an interview's requirement questions.
#[tauri::command]
#[specta::specta]
async fn interview_answers(
    state: State<'_, AppState>,
    id: String,
) -> Res<Vec<ka_core::interview::InterviewAnswer>> {
    state.app()?.interview_answers(&id).await
}

/// I3: score an interview. The design is judged as Submit judges it, but nothing is recorded
/// as a submission.
#[tauri::command]
#[specta::specta]
async fn interview_debrief(
    state: State<'_, AppState>,
    id: String,
    design: Design,
    asked: Vec<ka_core::interview::InterviewAsk>,
) -> Res<ka_core::interview::InterviewRubric> {
    let app = state.app()?;
    let (problem, ref_cost) = app.problem_for_judging(&id).await?;
    let registry = app.registry().clone();
    let judged = design.clone();
    let judgement = tauri::async_runtime::spawn_blocking(move || {
        ka_app::problems::judge_design(&problem, &judged, &registry, ref_cost)
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    app.interview_rubric(&id, &design, asked, &judgement).await
}

/// M8.5: judge a "same SLO, half the cost" try (the problem's tests, the challenge budget)
/// and record it. Open once the problem is solved.
#[tauri::command]
#[specta::specta]
async fn submit_challenge(
    state: State<'_, AppState>,
    id: String,
    design: Design,
) -> Res<ka_app::Judgement> {
    let app = state.app()?;
    let (problem, ref_cost) = app.challenge_for_judging(&id).await?;
    let registry = app.registry().clone();
    let judgement = tauri::async_runtime::spawn_blocking(move || {
        ka_app::problems::judge_design(&problem, &design, &registry, ref_cost)
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    app.record_challenge(&id, &judgement).await?;
    Ok(judgement)
}

#[tauri::command]
#[specta::specta]
async fn submissions(
    state: State<'_, AppState>,
    id: String,
) -> Res<Vec<ka_store::SubmissionSummary>> {
    state.app()?.submissions(&id).await
}

// --- N8: story mode ---------------------------------------------------------------------

/// The story's chapters with their state (`None` when the content has no story).
#[tauri::command]
#[specta::specta]
async fn story(state: State<'_, AppState>) -> Res<Option<ka_app::growth::StoryView>> {
    state.app()?.story().await
}

// --- N7: game days ----------------------------------------------------------------------

#[tauri::command]
#[specta::specta]
async fn game_days(state: State<'_, AppState>) -> Res<Vec<ka_app::gameday::DrillSummary>> {
    state.app()?.game_days().await
}

#[tauri::command]
#[specta::specta]
async fn game_day(state: State<'_, AppState>, id: String) -> Res<ka_app::gameday::DrillBriefing> {
    state.app()?.game_day(&id).await
}

/// Play a drill with the player's actions so far (deterministic: the run up to the last
/// action is the same as before it).
#[tauri::command]
#[specta::specta]
async fn game_day_run(
    state: State<'_, AppState>,
    id: String,
    seed: u32,
    actions: Vec<ka_core::gameday::DrillAction>,
) -> Res<ka_app::gameday::DrillRun> {
    state.app()?.game_day_run(&id, seed, actions).await
}

/// Finish a drill: judged again and kept for its best score and replay.
#[tauri::command]
#[specta::specta]
async fn game_day_finish(
    state: State<'_, AppState>,
    id: String,
    seed: u32,
    actions: Vec<ka_core::gameday::DrillAction>,
) -> Res<ka_app::gameday::DrillRun> {
    state.app()?.game_day_finish(&id, seed, actions).await
}

#[tauri::command]
#[specta::specta]
async fn game_day_results(
    state: State<'_, AppState>,
    id: String,
) -> Res<Vec<ka_store::gameday::DrillResultRow>> {
    state.app()?.game_day_results(&id).await
}

// --- N6: classroom mode (files only; dialogs here) -------------------------------------

use ka_app::classroom::{AssignmentDraft, AssignmentView, ClassResults, HandInImport};

/// A file the user picks or names in a dialog with one extension. `None` when cancelled.
async fn class_dialog(
    app: tauri::AppHandle,
    label: &'static str,
    ext: &'static str,
    save_as: Option<String>,
) -> Res<Option<PathBuf>> {
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let d = app.dialog().file().add_filter(label, &[ext]);
        match save_as {
            Some(name) => d.set_file_name(name).blocking_save_file(),
            None => d.blocking_pick_file(),
        }
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    picked
        .map(|p| {
            p.into_path()
                .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
        })
        .transpose()
}

#[tauri::command]
#[specta::specta]
async fn class_assignments(state: State<'_, AppState>, role: String) -> Res<Vec<AssignmentView>> {
    state.app()?.assignments(&role).await
}

#[tauri::command]
#[specta::specta]
async fn class_create(
    state: State<'_, AppState>,
    draft: AssignmentDraft,
) -> Res<ka_core::classroom::Assignment> {
    state.app()?.create_assignment(draft).await
}

#[tauri::command]
#[specta::specta]
async fn class_delete(state: State<'_, AppState>, id: String, role: String) -> Res<()> {
    state.app()?.delete_assignment(&id, &role).await
}

/// Save a teacher's assignment as a `.kbclass` file. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn class_save_assignment(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Res<Option<String>> {
    let svc = state.app()?;
    let bytes = svc.assignment_file(&id).await?;
    let Some(path) = class_dialog(
        app,
        "KataBox Arch assignment",
        "kbclass",
        Some(format!("{id}.kbclass")),
    )
    .await?
    else {
        return Ok(None);
    };
    std::fs::write(&path, bytes).map_err(AppError::from)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// A student imports a `.kbclass` file. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn class_import_assignment(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<AssignmentView>> {
    let svc = state.app()?;
    match class_dialog(app, "KataBox Arch assignment", "kbclass", None).await? {
        Some(path) => Ok(Some(svc.import_assignment(&path).await?)),
        None => Ok(None),
    }
}

/// A student saves a hand-in (`.kbhandin`). `None` when cancelled; else the path and how
/// many problems it holds.
#[tauri::command]
#[specta::specta]
async fn class_save_handin(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    assignment_id: String,
    student: String,
) -> Res<Option<(String, u32)>> {
    let svc = state.app()?;
    let (bytes, n) = svc.handin_file(&assignment_id, &student).await?;
    let name: String = student
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == ' ' || *c == '-')
        .collect();
    let suggested = format!("{} - {}.kbhandin", assignment_id, name.trim());
    let Some(path) = class_dialog(app, "KataBox Arch hand-in", "kbhandin", Some(suggested)).await?
    else {
        return Ok(None);
    };
    std::fs::write(&path, bytes).map_err(AppError::from)?;
    Ok(Some((path.to_string_lossy().into_owned(), n)))
}

/// A teacher imports hand-ins (several files at once); each is judged again. `None` when
/// cancelled; a file that can't be imported says why in its row.
#[tauri::command]
#[specta::specta]
async fn class_import_handins(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Res<Option<Vec<HandInImport>>> {
    let svc = state.app()?;
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("KataBox Arch hand-in", &["kbhandin"])
            .blocking_pick_files()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(files) = picked else {
        return Ok(None);
    };
    let mut out = Vec::new();
    for f in files.into_iter().take(200) {
        let path = f
            .into_path()
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let file = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        out.push(match svc.import_handin(&path).await {
            Ok(r) => r,
            Err(e) => HandInImport {
                file,
                student: None,
                verified: false,
                error: Some(
                    serde_json::to_value(e.code)
                        .ok()
                        .and_then(|v| v.as_str().map(str::to_owned))
                        .unwrap_or_default(),
                ),
            },
        });
    }
    Ok(Some(out))
}

#[tauri::command]
#[specta::specta]
async fn class_results(state: State<'_, AppState>, id: String) -> Res<ClassResults> {
    state.app()?.class_results(&id).await
}

/// N5: the editor's drafts, newest first.
#[tauri::command]
#[specta::specta]
async fn author_list(state: State<'_, AppState>) -> Res<Vec<ka_app::authoring::DraftSummary>> {
    state.app()?.list_drafts()
}

#[tauri::command]
#[specta::specta]
async fn author_get(state: State<'_, AppState>, id: String) -> Res<ka_core::author::ProblemDraft> {
    state.app()?.load_draft(&id)
}

#[tauri::command]
#[specta::specta]
async fn author_new(state: State<'_, AppState>, id: String) -> Res<ka_core::author::ProblemDraft> {
    state.app()?.new_draft(&id).await
}

#[tauri::command]
#[specta::specta]
async fn author_save(
    state: State<'_, AppState>,
    draft: ka_core::author::ProblemDraft,
) -> Res<ka_core::author::ProblemDraft> {
    state.app()?.save_draft_file(&draft)
}

#[tauri::command]
#[specta::specta]
async fn author_delete(state: State<'_, AppState>, id: String) -> Res<()> {
    state.app()?.delete_draft(&id)
}

/// N5: pick a saved design (Open dialog) as the draft's reference or naive design and save
/// the draft. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn author_import_design(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    naive: bool,
) -> Res<Option<ka_core::author::ProblemDraft>> {
    let svc = state.app()?;
    let mut draft = svc.load_draft(&id)?;
    let Some(path) = pick_file(app, None).await? else {
        return Ok(None);
    };
    let opened = svc.open_picked(&path).await?;
    if naive {
        draft.naive = Some(opened.design);
    } else {
        draft.reference = Some(opened.design);
    }
    svc.save_draft_file(&draft).map(Some)
}

/// N5: check a draft like any problem (structure, both languages, the judged rule, 20 seeds,
/// the half-cost search), off the UI thread.
#[tauri::command]
#[specta::specta]
async fn author_verify(
    state: State<'_, AppState>,
    id: String,
) -> Res<ka_core::author::VerifyReport> {
    let svc = state.app()?;
    let draft = svc.load_draft(&id)?;
    let work = svc.authoring_dir()?.join(".work").join(&id);
    let registry = svc.registry().clone();
    tauri::async_runtime::spawn_blocking(move || {
        ka_pack::author::verify(&draft, &work, &registry, 20)
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
}

/// N5: pack drafts as a `.kbpack` (Save dialog in Rust). `None` when cancelled; else the path
/// and the pack's SHA-256.
#[tauri::command]
#[specta::specta]
async fn author_export(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    ids: Vec<String>,
    info: ka_core::author::AuthorPack,
) -> Res<Option<(String, String)>> {
    let svc = state.app()?;
    let drafts = ids
        .iter()
        .map(|id| svc.load_draft(id))
        .collect::<Res<Vec<_>>>()?;
    let suggested = format!("{}.kbpack", info.id);
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("KataBox Arch pack", &["kbpack"])
            .set_file_name(suggested)
            .blocking_save_file()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(path) = picked else {
        return Ok(None);
    };
    let out = path
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let head = ka_pack::kbpack::PackHead {
        id: info.id,
        name: info.name,
        author: info.author,
        version: info.version,
        licence: info.licence,
        min_app: env!("CARGO_PKG_VERSION").to_owned(),
    };
    let work = svc.authoring_dir()?.join(".work").join("_pack");
    let registry = svc.registry().clone();
    let out2 = out.clone();
    let sha = tauri::async_runtime::spawn_blocking(move || {
        ka_pack::author::pack(&drafts, &head, &work, &out2, &registry)
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
    .map_err(|e| AppError::new(AppErrorCode::InvalidInput, e))?;
    Ok(Some((out.to_string_lossy().into_owned(), sha)))
}

/// N3: the data of a design document (measured on the problem's tests, or on the Sandbox's
/// normal traffic without a problem).
#[tauri::command]
#[specta::specta]
async fn design_doc(
    state: State<'_, AppState>,
    design: Design,
    problem_id: Option<String>,
) -> Res<ka_app::design_doc::DesignDoc> {
    state
        .app()?
        .design_doc(&design, problem_id.as_deref())
        .await
}

/// The newest quiet check: an older one stops within a simulated second.
#[derive(Default)]
struct QuietTurn(std::sync::Arc<std::sync::atomic::AtomicU64>);

/// ADR 0039: run the design being edited once on normal traffic, in the background. `None`: there
/// is nothing to say, or a newer check (or `quiet_stop`) took its place.
#[tauri::command]
#[specta::specta]
async fn quiet_check(
    state: State<'_, AppState>,
    turn: State<'_, QuietTurn>,
    design: Design,
    problem_id: Option<String>,
) -> Res<Option<ka_app::quiet::QuietCheck>> {
    let newest = turn.0.clone();
    let mine = newest.fetch_add(1, Ordering::SeqCst) + 1;
    state
        .app()?
        .quiet_check(design, problem_id.as_deref(), move || {
            newest.load(Ordering::SeqCst) != mine
        })
        .await
}

/// Stop the quiet check that is running, if any (the design changed, or the editor closed).
#[tauri::command]
#[specta::specta]
fn quiet_stop(turn: State<'_, QuietTurn>) {
    turn.0.fetch_add(1, Ordering::SeqCst);
}

/// The newest round of questions: an older one stops within a simulated second.
#[derive(Default)]
struct AskTurn(std::sync::Arc<std::sync::atomic::AtomicU64>);

/// 1.1 (ADR 0041): what a reviewer would ask about `design` on a problem. With `measure`, its
/// parts are switched off one by one first, which takes seconds. `None`: nothing is asked here,
/// or a newer round (or `asks_stop`) took its place.
#[tauri::command]
#[specta::specta]
async fn review_asks(
    state: State<'_, AppState>,
    turn: State<'_, AskTurn>,
    design: Design,
    problem_id: String,
    measure: bool,
) -> Res<Option<ka_app::asking::AskList>> {
    let newest = turn.0.clone();
    let mine = newest.fetch_add(1, Ordering::SeqCst) + 1;
    state
        .app()?
        .asks(design, &problem_id, measure, move || {
            newest.load(Ordering::SeqCst) != mine
        })
        .await
}

/// Strict mode (ADR 0041): every part of the design lost once, and the ordinary tests. `null`:
/// stopped, or a newer round took its place.
#[tauri::command]
#[specta::specta]
async fn strict_run(
    state: State<'_, AppState>,
    turn: State<'_, AskTurn>,
    design: Design,
    problem_id: String,
) -> Res<Option<ka_app::asking::Strict>> {
    let newest = turn.0.clone();
    let mine = newest.fetch_add(1, Ordering::SeqCst) + 1;
    state
        .app()?
        .strict_run(design, &problem_id, move || {
            newest.load(Ordering::SeqCst) != mine
        })
        .await
}

/// Stop switching parts off (the results closed, or the design changed).
#[tauri::command]
#[specta::specta]
fn review_asks_stop(turn: State<'_, AskTurn>) {
    turn.0.fetch_add(1, Ordering::SeqCst);
}

/// Remember an answer to one of those questions; `None` opens it again.
#[tauri::command]
#[specta::specta]
async fn answer_ask(
    state: State<'_, AppState>,
    design: Design,
    problem_id: String,
    key: String,
    answer: Option<ka_store::ReviewAnswer>,
) -> Res<()> {
    state
        .app()?
        .answer_ask(&design, &problem_id, &key, answer)
        .await
}

/// N3: show the Save dialog and write a Markdown design document with its SVG pictures next
/// to it. `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn save_design_doc(
    app: tauri::AppHandle,
    markdown: String,
    images: Vec<ka_app::design_doc::DocImage>,
    suggested_name: String,
) -> Res<Option<String>> {
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("Markdown", &["md"])
            .set_file_name(suggested_name)
            .blocking_save_file()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(path) = picked else {
        return Ok(None);
    };
    let path = path
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    ka_app::design_doc::write_design_doc(&path, &markdown, &images).map(Some)
}

/// N2: today's numbers flashcards (due ones first, then new ones), each with its drills.
#[tauri::command]
#[specta::specta]
async fn numbers_deck(
    state: State<'_, AppState>,
    today: String,
) -> Res<Vec<ka_app::practice::NumberCard>> {
    state.app()?.numbers_deck(&today, 5).await
}

/// The picture beside the problem list: a design. Its loads come on their own (`problem_loads`).
#[tauri::command]
#[specta::specta]
async fn problem_preview(
    state: State<'_, AppState>,
    id: String,
) -> Res<ka_app::problems::ProblemPreview> {
    state.app()?.problem_preview(&id).await
}

/// How busy the parts of that design are on a normal day.
#[tauri::command]
#[specta::specta]
async fn problem_loads(
    state: State<'_, AppState>,
    id: String,
) -> Res<Vec<ka_app::quiet::QuietLoad>> {
    state.app()?.problem_loads(&id).await
}

/// N1: a problem's cost vs latency chart.
#[tauri::command]
#[specta::specta]
async fn trade_off(state: State<'_, AppState>, id: String) -> Res<ka_app::problems::TradeOff> {
    state.app()?.trade_off(&id).await
}

/// Solved and attempted per difficulty, the streak (from the user's `today`) and what next.
#[tauri::command]
#[specta::specta]
async fn progress(state: State<'_, AppState>, today: String) -> Res<Progress> {
    state.app()?.progress(&today).await
}

// --- Window ---------------------------------------------------------------------------

// --- Printable Guide (M7b.3) ---------------------------------------------------------------

/// Show the Save dialog for a PDF; the path stays in Rust under a one-shot token (expires
/// after two minutes). `None` when cancelled.
#[tauri::command]
#[specta::specta]
async fn pick_pdf_path(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    suggested_name: String,
) -> Res<Option<u32>> {
    let svc = state.app()?;
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("PDF", &["pdf"])
            .set_file_name(suggested_name)
            .blocking_save_file()
    })
    .await
    .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    let Some(path) = picked else {
        return Ok(None);
    };
    let path = path
        .into_path()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
    Ok(Some(svc.remember_pdf_path(path)))
}

/// Print the page the main webview shows (the `/print` page, once it says it's ready) to
/// the path behind `token`. Returns the path written.
#[tauri::command]
#[specta::specta]
async fn print_pdf(window: WebviewWindow, state: State<'_, AppState>, token: u32) -> Res<String> {
    let path = state.app()?.take_pdf_path(token)?;
    pdf::print(&window, path.clone()).await?;
    Ok(path.to_string_lossy().into_owned())
}

/// The window title (the webview has no `setTitle` permission).
#[tauri::command]
#[specta::specta]
async fn set_window_title(window: WebviewWindow, title: String) -> Res<()> {
    let title: String = title.chars().take(200).collect();
    window
        .set_title(&title)
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
}

/// The UI reports whether the open design has unsaved changes.
#[tauri::command]
#[specta::specta]
async fn set_dirty(guard: State<'_, CloseGuard>, dirty: bool) -> Res<()> {
    guard.dirty.store(dirty, Ordering::SeqCst);
    Ok(())
}

/// Close the window after the user chose Save or Discard in the unsaved-changes dialog.
#[tauri::command]
#[specta::specta]
async fn confirm_close(window: WebviewWindow, guard: State<'_, CloseGuard>) -> Res<()> {
    guard.dirty.store(false, Ordering::SeqCst);
    window_state::save_now(&window);
    window
        .destroy()
        .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))
}

/// Every close (title-bar X, Alt+F4, the taskbar's Close) arrives as `CloseRequested`:
/// with unsaved changes it is held back and the UI asks Save / Discard / Cancel.
fn guard_close(window: &WebviewWindow) {
    let w = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event
            && w.try_state::<CloseGuard>()
                .is_some_and(|g| g.dirty.load(Ordering::SeqCst))
        {
            api.prevent_close();
            let _ = w.emit_to(w.label(), CLOSE_REQUESTED_EVENT, ());
        }
    });
}

// --- AI review (A9) ---------------------------------------------------------------------
// Requests go out from Rust only when the user starts one (ai_run, ai_followup,
// ai_interview_turn, ai_interview_debrief, test_ai_connection). The key enters through
// set_ai_key and never comes back.

#[tauri::command]
#[specta::specta]
async fn ai_config(state: State<'_, AppState>) -> Res<ka_app::ai::AiConfig> {
    state.app()?.ai_config().await
}

#[tauri::command]
#[specta::specta]
async fn set_ai_config(
    state: State<'_, AppState>,
    input: ka_app::ai::AiConfigInput,
) -> Res<ka_app::ai::AiConfig> {
    state.app()?.set_ai_config(input).await
}

#[tauri::command]
#[specta::specta]
async fn set_ai_fake(
    state: State<'_, AppState>,
    scenario: Option<String>,
) -> Res<ka_app::ai::AiConfig> {
    state.app()?.set_ai_fake(scenario).await
}

#[tauri::command]
#[specta::specta]
async fn set_ai_key(state: State<'_, AppState>, key: String) -> Res<ka_app::ai::AiConfig> {
    state.app()?.set_ai_key(key).await
}

#[tauri::command]
#[specta::specta]
async fn remove_ai_key(state: State<'_, AppState>) -> Res<ka_app::ai::AiConfig> {
    state.app()?.remove_ai_key().await
}

#[tauri::command]
#[specta::specta]
async fn reset_ai_previews(state: State<'_, AppState>) -> Res<ka_app::ai::AiConfig> {
    state.app()?.reset_ai_previews().await
}

#[tauri::command]
#[specta::specta]
async fn test_ai_connection(state: State<'_, AppState>) -> Res<ka_app::ai::AiConnection> {
    state.app()?.test_ai_connection().await
}

#[tauri::command]
#[specta::specta]
async fn ai_preview(
    state: State<'_, AppState>,
    request: ka_app::ai::AiRequest,
) -> Res<ka_app::ai::AiPreview> {
    state.app()?.ai_preview(request).await
}

#[tauri::command]
#[specta::specta]
async fn ai_run(
    state: State<'_, AppState>,
    request: ka_app::ai::AiRequest,
    request_id: u32,
    force: bool,
) -> Res<ka_app::ai::AiOutcome> {
    state.app()?.ai_run(request, request_id, force).await
}

#[tauri::command]
#[specta::specta]
async fn ai_cancel(state: State<'_, AppState>, request_id: u32) -> Res<()> {
    state.app()?.ai_cancel(request_id);
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn ai_latest(
    state: State<'_, AppState>,
    feature: String,
    problem_id: Option<String>,
    design: ka_core::Design,
) -> Res<Option<ka_app::ai::AiOutcome>> {
    state.app()?.ai_latest(feature, problem_id, design).await
}

#[tauri::command]
#[specta::specta]
async fn ai_thread(
    state: State<'_, AppState>,
    response_id: i64,
    question: u32,
) -> Res<Vec<ka_app::ai::AiTurn>> {
    state.app()?.ai_thread(response_id, question).await
}

#[tauri::command]
#[specta::specta]
async fn ai_followup(
    state: State<'_, AppState>,
    request: ka_app::ai::AiFollowupRequest,
    request_id: u32,
) -> Res<ka_app::ai::AiTurn> {
    state.app()?.ai_followup(request, request_id).await
}

// A9.4 the AI interviewer: each turn and the debrief connect only when the user sends them.

#[tauri::command]
#[specta::specta]
async fn ai_interview_start(
    state: State<'_, AppState>,
    problem_id: String,
    lang: String,
) -> Res<ka_app::ai::AiInterview> {
    state.app()?.ai_interview_start(problem_id, lang).await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview(state: State<'_, AppState>, id: i64) -> Res<ka_app::ai::AiInterview> {
    state.app()?.ai_interview(id).await
}

#[tauri::command]
#[specta::specta]
async fn ai_interviews(state: State<'_, AppState>) -> Res<Vec<ka_app::ai::AiInterviewSummary>> {
    state.app()?.ai_interviews().await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_pause(
    state: State<'_, AppState>,
    id: i64,
    paused: bool,
) -> Res<ka_app::ai::AiInterview> {
    state.app()?.ai_interview_pause(id, paused).await
}

/// Go on to the interview's next phase before the clock does.
#[tauri::command]
#[specta::specta]
async fn ai_interview_move_on(state: State<'_, AppState>, id: i64) -> Res<ka_app::ai::AiInterview> {
    state.app()?.ai_interview_move_on(id).await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_turn(
    state: State<'_, AppState>,
    id: i64,
    answer: String,
    design: ka_core::Design,
    request_id: u32,
) -> Res<ka_app::ai::AiInterview> {
    state
        .app()?
        .ai_interview_turn(id, answer, design, request_id)
        .await
}

#[tauri::command]
#[specta::specta]
async fn ai_interview_debrief(
    state: State<'_, AppState>,
    id: i64,
    submission_id: i64,
    request_id: u32,
) -> Res<ka_app::ai::AiInterview> {
    state
        .app()?
        .ai_interview_debrief(id, submission_id, request_id)
        .await
}

#[tauri::command]
#[specta::specta]
async fn ai_usage(state: State<'_, AppState>) -> Res<Vec<ka_app::ai::AiUsage>> {
    state.app()?.ai_usage().await
}

#[tauri::command]
#[specta::specta]
async fn clear_ai_history(state: State<'_, AppState>) -> Res<()> {
    state.app()?.clear_ai_history().await
}

// --- Setup ----------------------------------------------------------------------------

fn specta_builder() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new().commands(tauri_specta::collect_commands![
        app_info,
        registry,
        get_setting,
        set_setting,
        recent_files,
        forget_recent,
        open_design_dialog,
        open_recent,
        save_design,
        save_design_as,
        validate_design,
        start_run,
        control_run,
        run_result,
        find_breaking_point,
        list_problems,
        problem_brief,
        unlock_hint,
        save_draft,
        submit_design,
        interview_answers,
        design_costs,
        badges,
        history,
        watched_samples,
        export_progress,
        import_preview,
        import_apply,
        import_cancel,
        ai_config,
        set_ai_config,
        set_ai_fake,
        set_ai_key,
        remove_ai_key,
        reset_ai_previews,
        test_ai_connection,
        ai_preview,
        ai_run,
        ai_cancel,
        ai_latest,
        ai_thread,
        ai_followup,
        ai_interview_start,
        ai_interview,
        ai_interviews,
        ai_interview_pause,
        ai_interview_move_on,
        ai_interview_turn,
        ai_interview_debrief,
        ai_usage,
        clear_ai_history,
        backup_status,
        set_backup_options,
        backup_now,
        choose_backup_folder,
        clear_backup_folder,
        about_info,
        diagnostics,
        third_party_notices,
        open_in_katabox,
        interview_debrief,
        submit_challenge,
        submissions,
        trade_off,
        problem_preview,
        problem_loads,
        numbers_deck,
        design_doc,
        quiet_check,
        quiet_stop,
        review_asks,
        review_asks_stop,
        strict_run,
        answer_ask,
        author_list,
        author_get,
        author_new,
        author_save,
        author_delete,
        author_import_design,
        author_verify,
        author_export,
        class_assignments,
        class_create,
        class_delete,
        class_save_assignment,
        class_import_assignment,
        class_save_handin,
        class_import_handins,
        class_results,
        story,
        game_days,
        game_day,
        game_day_run,
        game_day_finish,
        game_day_results,
        save_design_doc,
        progress,
        list_samples,
        sample,
        lesson_measure,
        lesson_export,
        lesson_verify,
        lesson_load,
        decide_flows,
        lesson_index,
        lesson_covers,
        lesson,
        lesson_task,
        blueprint,
        learning,
        mark_learning,
        glossary,
        numbers,
        drills,
        check_estimate,
        estimate_statuses,
        list_flaws,
        flaw_which,
        flaw_switch_off,
        list_outages,
        outage_story,
        learning_paths,
        set_concept_played,
        set_sample_played,
        quiz,
        answer_quiz,
        reviews_due,
        resolve_queue,
        resolve_design,
        request_sequence,
        daily_kata,
        daily_time,
        open_dropped,
        take_launch_link,
        list_patterns,
        pattern,
        set_pattern_read,
        list_guide,
        concept,
        guide_page,
        set_guide_read,
        set_window_title,
        set_dirty,
        confirm_close,
        katabox_links,
        import_compose_dialog,
        pick_pdf_path,
        print_pdf,
        mermaid_text,
        share_payload,
        save_mermaid,
        preview_pack,
        apply_pack,
        cancel_pack,
        list_packs,
        uninstall_pack,
    ])
}

const BINDINGS: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../src/bindings.ts");
const REGISTRY_FIXTURE: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../src/test/fixtures/registry.json"
);

/// Write `apps/desktop/src/bindings.ts` (the export-bindings bin; debug builds of the app
/// also do it at startup). The file is checked in and `pnpm build` typechecks it.
pub fn export_bindings() {
    export_bindings_from(&specta_builder());
}

fn export_bindings_from(builder: &tauri_specta::Builder<tauri::Wry>) {
    let ts = specta_typescript::Typescript::default()
        .header(
            "// Generated by tauri-specta from apps/desktop/src-tauri/src/lib.rs. Do not edit.\n\
             // Regenerate: cargo run -p katabox-arch-desktop --features bindings --bin export-bindings\n\
             // @ts-nocheck",
        )
        // Times (ms) are 64-bit in Rust but far below 2^53.
        .bigint(specta_typescript::BigIntExportBehavior::Number);
    builder
        .export(ts, BINDINGS)
        .expect("failed to export TypeScript bindings");
}

/// Write the registry (as the `registry` command returns it) plus Rust's kind × kind
/// wiring matrix, for UI tests only: the fake API serves it, and the wiring parity test
/// checks the TypeScript evaluator reproduces the matrix. App code never imports it.
pub fn export_registry_fixture() {
    let registry = ka_core::registry();
    let matrix = registry.wiring.matrix();
    let fixture = serde_json::json!({
        "registry": registry,
        "matrix": matrix,
        "schema_version": ka_core::SCHEMA_VERSION,
    });
    let mut text = serde_json::to_string_pretty(&fixture).expect("serialize the registry fixture");
    text.push('\n');
    let path = std::path::Path::new(REGISTRY_FIXTURE);
    std::fs::create_dir_all(path.parent().expect("fixtures folder")).expect("create fixtures/");
    std::fs::write(path, text).expect("write the registry fixture");
}

const FRAME_FIXTURE: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../src/test/fixtures/frame.kaf"
);

/// Write a live-run frame Rust encoded, for the UI decoder's test only.
pub fn export_frame_fixture() {
    std::fs::write(FRAME_FIXTURE, ka_app::live::fixture_frame()).expect("write the frame fixture");
}

/// Debug builds keep their data in `<identifier>-dev` folders, so development and testing
/// never touch the user's real user.db.
fn data_folder(dir: PathBuf) -> PathBuf {
    if cfg!(debug_assertions) {
        let mut name = dir.file_name().unwrap_or_default().to_os_string();
        name.push("-dev");
        dir.with_file_name(name)
    } else {
        dir
    }
}

fn open_app(handle: &tauri::AppHandle) -> Res<App> {
    let dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| AppError::new(AppErrorCode::Internal, format!("app data folder: {e}")))?;
    // content.db is a bundled resource (built from content/ by build.rs).
    let content_db = handle
        .path()
        .resolve("content.db", tauri::path::BaseDirectory::Resource)
        .ok();
    let data = data_folder(dir);
    let paths = AppPaths {
        user_db: data.join("user.db"),
        dev_data: cfg!(debug_assertions),
        content_db,
        packs_dir: Some(data.join("packs")),
    };
    let mut app = tauri::async_runtime::block_on(App::open(paths))?;
    app.set_pack_opener(std::sync::Arc::new(ka_pack::kbpack::Opener));
    // A9: keys live in the system keychain. Building the store makes no request.
    app.set_key_store(std::sync::Arc::new(ka_review::SystemKeyStore::new()));
    Ok(app)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run_app() {
    let builder = specta_builder();
    #[cfg(debug_assertions)]
    {
        export_bindings_from(&builder);
        export_registry_fixture();
        export_frame_fixture();
    }

    let app = tauri::Builder::default();
    // F6 (ADR 0032): one app at a time. A second start (a `katabox-arch://` link from a browser)
    // hands its arguments to the running app and exits. Release builds only, so a development
    // build never hands off to an installed app. It must be the first plugin.
    #[cfg(not(debug_assertions))]
    let app = app.plugin(tauri_plugin_single_instance::init(|handle, argv, _cwd| {
        if let Some(window) = handle.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
        if let Some(link) = ka_app::links::link_in_args(argv.iter().skip(1)) {
            let _ = handle.emit_to("main", OPEN_LINK_EVENT, link);
        }
    }));
    // File pickers, used only from Rust commands: the webview gets no dialog permission.
    let app = app.plugin(tauri_plugin_dialog::init());
    // Auto-update is prepared but off: only a build with `--features updater` (and
    // tauri.updater.conf.json's key and endpoint) registers the plugin.
    #[cfg(feature = "updater")]
    let app = app.plugin(tauri_plugin_updater::Builder::new().build());
    // Typed commands go through tauri-specta; the two raw-bytes commands (an export's body,
    // the frames of an animation) can't be typed, so they're routed apart.
    let typed = builder.invoke_handler();
    let raw: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> =
        Box::new(tauri::generate_handler![save_export, run_frames]);
    app.invoke_handler(move |invoke| match invoke.message.command() {
        "save_export" | "run_frames" => raw(invoke),
        _ => typed(invoke),
    })
    .setup(|app| {
        let state = open_app(app.handle());
        if let Err(e) = &state {
            eprintln!("KataBox Arch could not start: {e}");
        }
        // U3: an automatic backup when one is due (never blocks the start; a failure is kept
        // for Settings → Data).
        let backed = state.is_ok();
        app.manage(AppState(state));
        if backed {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Ok(svc) = handle.state::<AppState>().app() {
                    svc.backup_if_due().await;
                }
            });
        }
        app.manage(CloseGuard::default());
        app.manage(QuietTurn::default());
        app.manage(AskTurn::default());
        app.manage(LaunchLink(std::sync::Mutex::new(
            ka_app::links::link_in_args(std::env::args().skip(1)),
        )));
        // The main window starts hidden: place it where it was, then show it.
        app.manage(window_state::Saved::default());
        if let Some(window) = app.get_webview_window("main") {
            window_state::restore(&window);
            window_state::watch(&window);
            guard_close(&window);
        }
        Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building KataBox Arch")
    .run(|handle, event| {
        // Q3: an automatic backup on exit too, when one is due (the same schedule as at start).
        if let tauri::RunEvent::Exit = event
            && let Some(state) = handle.try_state::<AppState>()
            && let Ok(svc) = state.app()
        {
            tauri::async_runtime::block_on(svc.backup_on_exit());
        }
    });
}
