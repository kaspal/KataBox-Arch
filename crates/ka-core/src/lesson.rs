//! The lesson recorder (L0, a developer tool): a draft sample built in the app, step by step,
//! from the design on the canvas, then written as `content/samples/<id>/` in the sample format
//! (`story::SampleDef` plus its `.kbarch` snapshots). Nothing here changes that format: a draft
//! step is a `StoryStep` whose snapshot is carried inline until export.

use serde::{Deserialize, Serialize};

use crate::Design;
use crate::story::{Callout, CalloutMetric, Camera, StepRun};

/// One recorded step: the design as it was on the canvas, and the step's fields.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct DraftStep {
    pub design: Design,
    /// The snapshot's file name (`naive.kbarch`). Steps with the same name share one file, so
    /// they must carry the same design.
    pub snapshot: String,
    pub title: String,
    pub title_es: String,
    #[serde(default)]
    pub title_pt: Option<String>,
    pub caption: String,
    pub caption_es: String,
    #[serde(default)]
    pub caption_pt: Option<String>,
    #[serde(default)]
    pub focus: Vec<String>,
    #[serde(default)]
    pub camera: Option<Camera>,
    #[serde(default)]
    pub run: Option<StepRun>,
    #[serde(default)]
    pub callout: Option<Callout>,
}

/// A lesson being recorded: the sample's header and its steps, in order.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LessonDraft {
    pub id: String,
    pub number: u32,
    pub title: String,
    pub title_es: String,
    pub summary: String,
    pub summary_es: String,
    #[serde(default)]
    pub title_pt: Option<String>,
    #[serde(default)]
    pub summary_pt: Option<String>,
    #[serde(default)]
    pub problem: Option<String>,
    pub steps: Vec<DraftStep>,
    /// The lesson check (I1); the recorder carries it through Load and Export unchanged.
    #[serde(default)]
    pub quiz: Vec<crate::quiz::QuizQuestion>,
}

/// Every callout metric of one simulated step, measured the way `validate --run` measures it.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct StepMeasure {
    pub p95_ms: f64,
    pub error_rate: f64,
    pub throughput_rps: f64,
    pub cost_month: f64,
    pub lost: f64,
}

impl StepMeasure {
    pub fn get(&self, m: CalloutMetric) -> f64 {
        match m {
            CalloutMetric::P95Ms => self.p95_ms,
            CalloutMetric::ErrorRate => self.error_rate,
            CalloutMetric::ThroughputRps => self.throughput_rps,
            CalloutMetric::CostMonth => self.cost_month,
            CalloutMetric::Lost => self.lost,
        }
    }
}

/// One callout number checked against the simulator.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalloutCheck {
    /// 1-based.
    pub step: u32,
    /// `after` or `before`.
    pub which: String,
    pub metric: CalloutMetric,
    pub written: f64,
    pub measured: f64,
    /// Within the tolerance `validate --run` allows.
    pub ok: bool,
}

/// What "Verify" found for one exported sample: structural issues and every callout.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LessonCheck {
    pub issues: Vec<String>,
    pub callouts: Vec<CalloutCheck>,
}

/// The files an export wrote, relative to the content folder.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LessonExport {
    pub dir: String,
    pub files: Vec<String>,
}

/// A sample id or snapshot stem: lowercase letters, digits and single dashes.
pub fn valid_slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 64
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !s.starts_with('-')
        && !s.ends_with('-')
        && !s.contains("--")
}

/// A snapshot file name: a slug and `.kbarch`.
pub fn valid_snapshot_name(s: &str) -> bool {
    s.strip_suffix(".kbarch").is_some_and(valid_slug)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs_and_snapshot_names() {
        assert!(valid_slug("news-feed-fan-out"));
        assert!(valid_slug("de10"));
        for bad in ["", "-a", "a-", "a--b", "A", "a b", "../x", "a.b"] {
            assert!(!valid_slug(bad), "{bad}");
        }
        assert!(valid_snapshot_name("naive.kbarch"));
        assert!(!valid_snapshot_name("naive"));
        assert!(!valid_snapshot_name("../naive.kbarch"));
        assert!(!valid_snapshot_name(".kbarch"));
    }
}
