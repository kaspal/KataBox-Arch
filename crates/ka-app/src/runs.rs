//! Live runs behind the commands: one run at a time, controlled by id.

use std::sync::Arc;
use std::sync::atomic::Ordering;

use ka_core::Design;
use ka_sim::{RunResult, SimError, SimOptions, compile};
use serde::{Deserialize, Serialize};

use crate::asking::LossReplay;
use crate::live::{Control, FrameSink, LiveCore, LiveRun};
use crate::sandbox::{SandboxPreset, sandbox_scenario};
use crate::{App, AppError, AppErrorCode, Result};

/// What the UI needs to read a run's frames: node and edge indices map to these ids.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct RunInfo {
    pub run_id: u32,
    pub duration_s: f64,
    /// The share of requests simulated (1 = all).
    pub sample_factor: f64,
    /// Card ids by frame node index.
    pub nodes: Vec<String>,
    /// Connection ids by frame edge index.
    pub edges: Vec<String>,
    /// Request type ids by frame type index.
    pub request_types: Vec<String>,
    /// The run's chaos (the preset's and any injected), for the timeline's markers.
    pub chaos: Vec<ka_core::scenario::ChaosEvent>,
    /// Where playback starts (an injection resumes from the moment it was made).
    pub start_s: f64,
}

/// What to run: the design, the traffic (a Sandbox preset, or a problem's test), the speed,
/// chaos the user injected, and where to start playing.
#[derive(Debug, Clone, PartialEq)]
pub struct RunRequest {
    pub preset: SandboxPreset,
    /// A problem's test instead of the Sandbox preset (hidden tests too: their definition is
    /// loaded here and never sent back).
    pub problem: Option<ProblemTest>,
    /// The traffic a lesson measured this design with (`caching/full`), instead of the preset.
    pub lesson: Option<String>,
    /// 1.1: a problem's calm test without one part (ADR 0041), instead of the preset.
    pub loss: Option<LossReplay>,
    pub speed: f64,
    pub chaos: Vec<ka_core::scenario::ChaosEvent>,
    pub start_s: f64,
    /// A8.5: a Sandbox run's length (60, 120 or 300 s; others are refused). Problem tests keep
    /// their own length, so this never touches a verdict.
    pub duration_s: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ProblemTest {
    pub problem_id: String,
    pub test_id: String,
}

/// A control sent to the live run.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum RunControl {
    Pause,
    Resume,
    /// Jump to this simulated second (playback pauses there).
    Seek(f64),
    /// 0.25, 0.5, 1, 2, 4 or 8.
    Speed(f64),
    Stop,
}

pub(crate) fn sim_error(e: SimError) -> AppError {
    match e {
        SimError::NoPath { .. } => AppError::new(AppErrorCode::NoPath, e.to_string()),
        SimError::BadScenario(_) => AppError::new(AppErrorCode::Internal, e.to_string()),
    }
}

/// Sandbox runs use one fixed seed, so the same design always plays the same way and an
/// edited design restarts comparably (plan ★13).
pub use ka_sim::sandbox::SANDBOX_SEED;

/// The Sandbox's breaking point for `design`: its normal mix, grown until it fails the
/// Sandbox limits (p95 200 ms, 1% errors). Pure and possibly a few seconds long: the command
/// runs it off the async runtime, with a clone of the registry.
pub fn breaking_point(
    design: &Design,
    registry: &ka_core::Registry,
) -> Result<ka_sim::BreakingPoint> {
    if let Some(first) = ka_core::validate(design, registry).first() {
        return Err(AppError::new(
            AppErrorCode::InvalidDesign,
            format!("{first:?}"),
        ));
    }
    let scenario = sandbox_scenario(design, registry, SandboxPreset::Normal).map_err(sim_error)?;
    ka_sim::find_limit(
        design,
        registry,
        &scenario,
        SANDBOX_SEED,
        ka_sim::Limits::default(),
    )
    .map_err(sim_error)
}

impl App {
    /// Start a live run of `design`, replacing any run in progress.
    pub async fn start_run(
        &self,
        design: &Design,
        request: RunRequest,
        sink: impl FrameSink,
    ) -> Result<RunInfo> {
        let RunRequest {
            preset,
            problem,
            lesson,
            loss,
            speed,
            chaos,
            start_s,
            duration_s,
        } = request;
        if let Some(d) = duration_s
            && !ka_sim::sandbox::SANDBOX_DURATIONS_S.contains(&d)
        {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                format!("run length {d} s isn't one of 60, 120, 300"),
            ));
        }
        if !start_s.is_finite() || start_s < 0.0 || chaos.len() > 64 {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                "start time or chaos list out of range",
            ));
        }
        let issues = self.validate(design);
        if let Some(first) = issues.first() {
            return Err(AppError::new(
                AppErrorCode::InvalidDesign,
                format!("{first:?}"),
            ));
        }
        // The scenario, its seed, and the chaos the timeline may show.
        let (mut scenario, seed, mut shown, opts) = match (&problem, &lesson) {
            _ if loss.is_some() => {
                let l = loss.as_ref().expect("checked");
                self.loss_run(design, l).await?
            }
            (None, Some(run)) => {
                let t = self.lesson_traffic(run).await?;
                let shown = t.scenario.chaos.clone();
                (t.scenario, t.seed, shown, SimOptions::default())
            }
            (None, None) => {
                let mut s = sandbox_scenario(design, &self.registry, preset).map_err(sim_error)?;
                if let Some(d) = duration_s {
                    s.duration_s = d;
                }
                let shown = s.chaos.clone();
                (s, SANDBOX_SEED, shown, SimOptions::default())
            }
            (Some(pt), _) => {
                let def = self.problem_def(&pt.problem_id).await?;
                let test = def.test(&pt.test_id).ok_or_else(|| {
                    AppError::new(AppErrorCode::NotFound, format!("test {}", pt.test_id))
                })?;
                let s = def.scenario(test);
                // A hidden test's chaos never reaches the UI.
                let shown = if test.hidden {
                    Vec::new()
                } else {
                    s.chaos.clone()
                };
                // The judged run's seed and options: a replay is that run.
                (
                    s,
                    ka_judge::test_seed(&def.id, &test.id),
                    shown,
                    ka_judge::options_for(&def, test),
                )
            }
        };
        scenario.chaos.extend(chaos.iter().cloned());
        shown.extend(chaos);
        let compiled =
            Arc::new(compile(design, &self.registry, &scenario, &opts).map_err(sim_error)?);
        let info = RunInfo {
            run_id: self.next_run.fetch_add(1, Ordering::Relaxed),
            duration_s: scenario.duration_s,
            sample_factor: compiled.sample,
            nodes: compiled.nodes.iter().map(|n| n.id.clone()).collect(),
            edges: design.edges.iter().map(|e| e.id.clone()).collect(),
            request_types: compiled.types.iter().map(|t| t.def.id.clone()).collect(),
            chaos: shown,
            start_s: start_s.min(scenario.duration_s),
        };
        // Stop the old run first (its thread joins on drop), outside the lock.
        let old = self.live_slot().take();
        drop(old);
        let mut core = LiveCore::new(compiled, design, seed);
        if info.start_s > 0.0 {
            core.seek((info.start_s * 1e6) as u64);
        }
        let run = LiveRun::start(core, sink, speed);
        *self.live_slot() = Some((info.run_id, run));
        Ok(info)
    }

    /// 1.1: the traffic, seed and options `ka_judge::losing` measures with, so the replay is that
    /// run. Losing one copy has no marker on the timeline: it has no written form.
    async fn loss_run(
        &self,
        design: &Design,
        l: &LossReplay,
    ) -> Result<(
        ka_core::scenario::Scenario,
        u64,
        Vec<ka_core::scenario::ChaosEvent>,
        SimOptions,
    )> {
        use ka_judge::losing;
        let def = self.problem_def(&l.problem_id).await?;
        let drill = self.is_which(&l.problem_id).await;
        if l.part.is_some() && !drill && !self.is_solved(&l.problem_id).await? {
            return Err(AppError::new(
                AppErrorCode::ReviewLocked,
                format!("questions of {}", l.problem_id),
            ));
        }
        let missing = |what: &str| AppError::new(AppErrorCode::NotFound, what.to_owned());
        let test = losing::calm_test(&def).ok_or_else(|| missing("calm test"))?;
        let (mut s, opts) = (def.scenario(test), losing::options(&def));
        s.chaos.clear();
        let mut shown = Vec::new();
        if let Some(zone) = l.part.as_ref().filter(|p| {
            // Only a drill switches off whole zones.
            drill && design.groups.iter().any(|g| &g.id == *p)
        }) {
            let event = losing::zone_event(zone, losing::loss_at(test));
            shown.push(event.clone());
            s.chaos.push(event);
        } else if let Some(part) = &l.part {
            let compiled = compile(design, &self.registry, &s, &opts).map_err(sim_error)?;
            let i = design.nodes.iter().position(|n| &n.id == part);
            let i = i.ok_or_else(|| missing(part))?;
            let how = ka_core::loss::losing(
                &self.registry,
                &design.nodes[i],
                compiled.nodes[i].spec.instances,
            );
            let copies = match how {
                ka_core::loss::Losing::OneOf(n) => n,
                _ => 1,
            };
            let event = losing::loss_event(part, copies, losing::loss_at(test));
            if copies == 1 {
                shown.push(event.clone());
            }
            s.chaos.push(event);
        }
        Ok((s, ka_judge::test_seed(&def.id, &test.id), shown, opts))
    }

    pub fn control_run(&self, run_id: u32, control: RunControl) -> Result<()> {
        let mut slot = self.live_slot();
        if !matches!(slot.as_ref(), Some((id, _)) if *id == run_id) {
            return Err(AppError::new(
                AppErrorCode::NotFound,
                format!("run {run_id}"),
            ));
        }
        let c = match control {
            RunControl::Pause => Control::Pause,
            RunControl::Resume => Control::Resume,
            RunControl::Seek(t) if t.is_finite() => Control::Seek(t),
            RunControl::Speed(s) if s.is_finite() && s > 0.0 => Control::Speed(s),
            RunControl::Stop => {
                let old = slot.take();
                drop(slot);
                drop(old);
                return Ok(());
            }
            other => {
                return Err(AppError::new(
                    AppErrorCode::InvalidInput,
                    format!("{other:?}"),
                ));
            }
        };
        if let Some((_, run)) = slot.as_ref() {
            run.control(c);
        }
        Ok(())
    }

    /// The finished run's full result (None while it is still playing).
    pub fn run_result(&self, run_id: u32) -> Result<Option<RunResult>> {
        match self.live_slot().as_ref() {
            Some((id, run)) if *id == run_id => Ok(run.result()),
            _ => Err(AppError::new(
                AppErrorCode::NotFound,
                format!("run {run_id}"),
            )),
        }
    }

    fn live_slot(&self) -> std::sync::MutexGuard<'_, Option<(u32, LiveRun)>> {
        self.live.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc::{Sender, channel};
    use std::time::Duration;

    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;

    struct Collect(Sender<Vec<u8>>);
    impl FrameSink for Collect {
        fn send(&mut self, frame: Vec<u8>) -> bool {
            self.0.send(frame).is_ok()
        }
    }

    fn req(preset: SandboxPreset, speed: f64) -> RunRequest {
        RunRequest {
            preset,
            problem: None,
            lesson: None,
            loss: None,
            speed,
            chaos: Vec::new(),
            start_s: 0.0,
            duration_s: None,
        }
    }

    async fn app() -> App {
        App::open(AppPaths {
            user_db: temp_dir("runs").join("user.db"),
            dev_data: true,
            content_db: None,
            packs_dir: None,
        })
        .await
        .unwrap()
    }

    /// A8.5: a Sandbox run may last 60, 120 or 300 s; other lengths are refused.
    #[tokio::test]
    async fn a_sandbox_run_takes_its_length_from_the_request() {
        let app = app().await;
        let design = crate::kbarch::tests::sample();
        let (tx, _rx) = channel();
        let mut r = req(SandboxPreset::Spike, 8.0);
        r.duration_s = Some(120.0);
        let info = app
            .start_run(&design, r, Collect(tx.clone()))
            .await
            .unwrap();
        assert_eq!(info.duration_s, 120.0);
        let mut bad = req(SandboxPreset::Normal, 1.0);
        bad.duration_s = Some(90.0);
        assert_eq!(
            app.start_run(&design, bad, Collect(tx))
                .await
                .unwrap_err()
                .code,
            AppErrorCode::InvalidInput
        );
    }

    #[tokio::test]
    async fn a_run_starts_streams_and_stops_by_id() {
        let app = app().await;
        let design = crate::kbarch::tests::sample();
        let (tx, rx) = channel();
        let info = app
            .start_run(&design, req(SandboxPreset::Normal, 8.0), Collect(tx))
            .await
            .unwrap();
        assert_eq!(info.nodes.len(), design.nodes.len());
        assert_eq!(info.edges.len(), design.edges.len());
        assert_eq!(info.request_types, vec!["read", "write"]);
        let f = rx.recv_timeout(Duration::from_secs(5)).expect("a frame");
        assert_eq!(&f[0..4], b"KAF1");
        assert_eq!(
            app.control_run(info.run_id + 1, RunControl::Pause)
                .unwrap_err()
                .code,
            AppErrorCode::NotFound
        );
        app.control_run(info.run_id, RunControl::Speed(2.0))
            .unwrap();
        assert!(app.run_result(info.run_id).unwrap().is_none());
        app.control_run(info.run_id, RunControl::Stop).unwrap();
        assert_eq!(
            app.run_result(info.run_id).unwrap_err().code,
            AppErrorCode::NotFound
        );
    }

    #[tokio::test]
    async fn a_new_run_replaces_the_old_one() {
        let app = app().await;
        let design = crate::kbarch::tests::sample();
        let (tx1, rx1) = channel();
        let first = app
            .start_run(&design, req(SandboxPreset::Normal, 1.0), Collect(tx1))
            .await
            .unwrap();
        let (tx2, _rx2) = channel();
        let second = app
            .start_run(&design, req(SandboxPreset::Spike, 1.0), Collect(tx2))
            .await
            .unwrap();
        assert_ne!(first.run_id, second.run_id);
        // The first run's thread has stopped: its channel drains, then closes.
        while rx1.recv_timeout(Duration::from_secs(5)).is_ok() {}
        assert_eq!(
            app.control_run(first.run_id, RunControl::Pause)
                .unwrap_err()
                .code,
            AppErrorCode::NotFound
        );
    }

    #[tokio::test]
    async fn injected_chaos_joins_the_run_which_starts_where_it_was_injected() {
        let app = app().await;
        let design = crate::kbarch::tests::sample();
        let (tx, rx) = channel();
        let kill = ka_core::scenario::ChaosEvent::Kill {
            target: ka_core::scenario::Selector {
                id: Some("app-1".into()),
                ..Default::default()
            },
            at: 12.0,
            for_s: None,
        };
        let info = app
            .start_run(
                &design,
                RunRequest {
                    preset: SandboxPreset::Normal,
                    problem: None,
                    lesson: None,
                    loss: None,
                    speed: 1.0,
                    chaos: vec![kill.clone()],
                    start_s: 12.0,
                    duration_s: None,
                },
                Collect(tx),
            )
            .await
            .unwrap();
        assert_eq!(info.chaos, vec![kill]);
        assert_eq!(info.start_s, 12.0);
        let f = rx.recv_timeout(Duration::from_secs(5)).expect("a frame");
        let t_ms = u32::from_le_bytes([f[10], f[11], f[12], f[13]]);
        assert!(t_ms >= 12_000, "{t_ms}");
    }

    #[test]
    fn the_breaking_point_names_the_first_card_to_give_way() {
        let design = crate::kbarch::tests::sample();
        let b = breaking_point(&design, &ka_core::registry()).unwrap();
        assert!(b.limit_rps > b.base_rps * 0.25, "{b:?}");
        let mut no_path = design.clone();
        no_path.edges.clear();
        assert_eq!(
            breaking_point(&no_path, &ka_core::registry())
                .unwrap_err()
                .code,
            AppErrorCode::NoPath
        );
    }

    #[tokio::test]
    async fn a_design_without_a_path_is_refused_with_no_path() {
        let app = app().await;
        let mut design = crate::kbarch::tests::sample();
        design.edges.clear();
        let (tx, _rx) = channel();
        let err = app
            .start_run(&design, req(SandboxPreset::Normal, 1.0), Collect(tx))
            .await
            .unwrap_err();
        assert_eq!(err.code, AppErrorCode::NoPath);
    }
}
