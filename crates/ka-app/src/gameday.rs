//! N7: game days. The drills come from `content.db` (`gameday` docs rows); a play is the
//! drill run with the player's actions, judged by `ka-judge` (deterministic), and a finished
//! drill is kept in `user.db` with its seed and actions so it replays exactly (ADR 0023).

use ka_core::Design;
use ka_core::gameday::{AlertRule, DrillAction, MitigationDef};
pub use ka_judge::gameday::DrillRun;
use ka_judge::gameday::{DrillDoc, run_drill};
use ka_store::gameday::DrillResultRow;
use serde::Serialize;

use crate::{App, AppError, AppErrorCode, Result};

/// The most actions a play may take (a menu click each).
pub const MAX_ACTIONS: usize = 40;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DrillSummary {
    pub id: String,
    pub number: u32,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    pub outage: String,
    pub plays: u32,
    pub best: Option<u32>,
    /// The system on call, healthy and unmeasured: what will go wrong is not in it.
    pub design: Design,
}

/// What the player sees before and during a drill: never the incidents themselves.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DrillBriefing {
    pub id: String,
    pub number: u32,
    pub title: String,
    pub title_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub title_pt: Option<String>,
    pub brief: String,
    pub brief_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub brief_pt: Option<String>,
    pub runbook: String,
    pub runbook_es: String,
    /// ADR 0026: Brazilian Portuguese; None when the content has none (show English).
    pub runbook_pt: Option<String>,
    pub duration_s: f64,
    pub alerts: Vec<AlertRule>,
    pub mitigations: Vec<MitigationDef>,
    pub design: Design,
    /// The seed of the next play (each play's onset differs).
    pub next_seed: u32,
}

impl App {
    async fn drill_doc(&self, id: &str) -> Result<DrillDoc> {
        let row = self
            .content()?
            .doc("gameday", id)
            .await
            .map_err(AppError::from)?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, format!("drill {id}")))?;
        serde_json::from_str(&row.json)
            .map_err(|e| AppError::new(AppErrorCode::Internal, format!("content.db: {e}")))
    }

    /// Every drill, by number, with the player's best score.
    pub async fn game_days(&self) -> Result<Vec<DrillSummary>> {
        let results = self
            .user
            .drill_results(None)
            .await
            .map_err(AppError::from)?;
        let mut out = Vec::new();
        for row in self
            .content()?
            .docs("gameday")
            .await
            .map_err(AppError::from)?
        {
            let Ok(doc) = serde_json::from_str::<DrillDoc>(&row.json) else {
                continue;
            };
            let mine: Vec<_> = results
                .iter()
                .filter(|r| r.drill_id == doc.def.id)
                .collect();
            out.push(DrillSummary {
                id: doc.def.id.clone(),
                number: doc.def.number,
                title: doc.def.title.clone(),
                title_es: doc.def.title_es.clone(),
                title_pt: crate::problems::pt(&doc.def.title_pt),
                outage: doc.def.outage.clone(),
                plays: u32::try_from(mine.len()).unwrap_or(u32::MAX),
                best: mine.iter().map(|r| r.points).max(),
                design: doc.design,
            });
        }
        out.sort_by_key(|d| d.number);
        Ok(out)
    }

    pub async fn game_day(&self, id: &str) -> Result<DrillBriefing> {
        let doc = self.drill_doc(id).await?;
        let plays = self
            .user
            .drill_results(Some(id))
            .await
            .map_err(AppError::from)?
            .len();
        let d = doc.def;
        Ok(DrillBriefing {
            id: d.id,
            number: d.number,
            title: d.title,
            title_es: d.title_es,
            title_pt: crate::problems::pt(&d.title_pt),
            brief: d.brief,
            brief_es: d.brief_es,
            brief_pt: crate::problems::pt(&d.brief_pt),
            runbook: d.runbook,
            runbook_es: d.runbook_es,
            runbook_pt: crate::problems::pt(&d.runbook_pt),
            duration_s: d.duration_s,
            alerts: d.alerts,
            mitigations: d.mitigations,
            design: doc.design,
            next_seed: u32::try_from(plays).unwrap_or(0) + 1,
        })
    }

    fn check_actions(doc: &DrillDoc, actions: &[DrillAction]) -> Result<()> {
        if actions.len() > MAX_ACTIONS
            || actions.iter().any(|a| {
                !(0.0..=doc.def.duration_s).contains(&a.at_s)
                    || !doc.def.mitigations.iter().any(|m| m.id == a.mitigation)
            })
        {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                "an action the drill doesn't offer",
            ));
        }
        Ok(())
    }

    /// Play the drill with these actions (the UI shows it up to its clock).
    pub async fn game_day_run(
        &self,
        id: &str,
        seed: u32,
        actions: Vec<DrillAction>,
    ) -> Result<DrillRun> {
        let doc = self.drill_doc(id).await?;
        Self::check_actions(&doc, &actions)?;
        let registry = self.registry().clone();
        tokio::task::spawn_blocking(move || run_drill(&doc, seed, &actions, &registry))
            .await
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?
            .map_err(crate::runs::sim_error)
    }

    /// Finish a drill: judged again here and kept. Returns the run (with its score).
    pub async fn game_day_finish(
        &self,
        id: &str,
        seed: u32,
        actions: Vec<DrillAction>,
    ) -> Result<DrillRun> {
        let run = self.game_day_run(id, seed, actions.clone()).await?;
        let s = &run.score;
        let json = serde_json::to_string(&actions)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        self.user
            .record_drill(
                id,
                seed,
                &json,
                s.points,
                s.notice_s,
                s.mitigate_s,
                s.error_share,
                s.cost_month,
            )
            .await
            .map_err(AppError::from)?;
        Ok(run)
    }

    /// Finished plays of a drill, newest first (each replays from its seed and actions).
    pub async fn game_day_results(&self, id: &str) -> Result<Vec<DrillResultRow>> {
        self.user
            .drill_results(Some(id))
            .await
            .map_err(AppError::from)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;
    use ka_core::ComponentKind as K;
    use ka_core::gameday::{AlertMetric, DrillDef, MitigationEffect};
    use ka_core::scenario::{ChaosEvent, Selector};

    async fn app() -> App {
        let dir = temp_dir("gameday");
        let problem: ka_core::problem::ProblemDef = toml::from_str(
            r#"
id = "outage--demo"
number = 1
set = 1
difficulty = "easy"
title = "Demo"
title_es = "Demo"
teaches = "x"
teaches_es = "x"
[nfr]
peak_rps = 500
p95_ms = 100
availability = 0.999
budget_usd = 2000
[[request_types]]
id = "read"
share = 1.0
route = ["compute", "datastore"]
[[tests]]
id = "normal"
name = "Normal"
name_es = "Normal"
[pass]
error_rate = 0.01
"#,
        )
        .unwrap();
        let def = DrillDef {
            id: "demo".into(),
            number: 1,
            outage: "demo".into(),
            title: "Something shipped".into(),
            title_es: "Algo salió".into(),
            title_pt: Default::default(),
            brief: "b".into(),
            brief_es: "b".into(),
            brief_pt: Default::default(),
            runbook: "r".into(),
            runbook_es: "r".into(),
            runbook_pt: Default::default(),
            duration_s: 60.0,
            incidents: vec![ChaosEvent::Deploy {
                target: Selector {
                    kind: Some(K::App),
                    ..Default::default()
                },
                at: 0.0,
                error_rate: 0.3,
                add_ms: 0.0,
                for_s: None,
            }],
            onset_from_s: 10.0,
            onset_to_s: 15.0,
            alerts: vec![AlertRule {
                id: "errors".into(),
                name: "E".into(),
                name_es: "E".into(),
                name_pt: Default::default(),
                metric: AlertMetric::ErrorRate,
                above: 0.05,
                for_s: 2,
            }],
            mitigations: vec![MitigationDef {
                id: "rollback".into(),
                name: "R".into(),
                name_es: "R".into(),
                name_pt: Default::default(),
                effect: MitigationEffect::End {
                    incident: 0,
                    delay_s: 2.0,
                },
            }],
            recovered_below: 0.01,
            recovered_p95_ms: None,
            solution: vec!["rollback".into()],
        };
        let doc = DrillDoc {
            def,
            problem,
            design: crate::problems::tests::design(),
            budget: 2000.0,
        };
        let content = dir.join("content.db");
        ka_store::write_content(
            &content,
            &ka_store::ContentData {
                docs: vec![ka_store::DocRow {
                    kind: "gameday".into(),
                    id: "demo".into(),
                    json: serde_json::to_string(&doc).unwrap(),
                }],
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
    async fn a_drill_plays_finishes_and_replays() {
        let app = app().await;
        let list = app.game_days().await.unwrap();
        assert_eq!((list.len(), list[0].best), (1, None));
        let b = app.game_day("demo").await.unwrap();
        assert_eq!((b.next_seed, b.mitigations.len()), (1, 1));
        let idle = app.game_day_run("demo", 1, vec![]).await.unwrap();
        assert!(!idle.alerts.is_empty() && idle.score.mitigate_s.is_none());
        let onset = idle.score.onset_s;
        let act = vec![DrillAction {
            at_s: onset + 5.0,
            mitigation: "rollback".into(),
        }];
        let partial = app.game_day_run("demo", 1, act.clone()).await.unwrap();
        // The same up to the action, recovered after.
        let upto = (onset + 5.0) as usize;
        assert_eq!(idle.series[..upto], partial.series[..upto]);
        assert!(partial.score.mitigate_s.is_some());
        let done = app.game_day_finish("demo", 1, act.clone()).await.unwrap();
        assert_eq!(done, partial, "finishing judges the same run");
        assert_eq!(
            app.game_days().await.unwrap()[0].best,
            Some(done.score.points)
        );
        assert_eq!(app.game_day("demo").await.unwrap().next_seed, 2);
        // Replay: the stored seed and actions give the same run.
        let r = &app.game_day_results("demo").await.unwrap()[0];
        let again: Vec<DrillAction> = serde_json::from_str(&r.actions).unwrap();
        assert_eq!(app.game_day_run("demo", r.seed, again).await.unwrap(), done);
        // Actions the drill doesn't offer are refused.
        let bad = vec![DrillAction {
            at_s: 5.0,
            mitigation: "reboot-everything".into(),
        }];
        assert_eq!(
            app.game_day_run("demo", 1, bad).await.unwrap_err().code,
            AppErrorCode::InvalidInput
        );
    }
}
