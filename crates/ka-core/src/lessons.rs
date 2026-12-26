//! Guided lessons, practice tasks and growing systems (`content/lessons/`, ADR 0040): what a
//! finished file says. They are written in KataBox Mobile and come over with
//! `scripts/sync-lessons.mjs`; every number in them is already in its place.
//!
//! A scene is the same system in several states. Each state is written out in full, so whoever
//! draws it needs nothing else.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::Design;
use crate::crosslinks::KataboxLink;
use crate::registry::ComponentKind;
use crate::scenario::Scenario;

/// A text in the two languages lessons have.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Words {
    pub en: String,
    pub es: String,
}

/// How a part is doing. Left out: nothing special.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Mood {
    /// It has more to do than it can.
    Hot,
    Down,
    /// It runs, and holds nothing.
    Empty,
    /// Not what this is about.
    Faint,
    /// It has just come.
    New,
}

/// Good, careful, bad, or just a fact.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Tone {
    Ok,
    Warn,
    Bad,
    Note,
}

/// A colour that belongs to the story (a traffic light, a tulip), not to what it means elsewhere.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum StoryColour {
    Orange,
    Yellow,
    Red,
    Green,
    Blue,
    Violet,
    Sand,
    Slab,
    Slate,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ScenePart {
    pub id: String,
    /// None: the empty place of a design to finish.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<ComponentKind>,
    /// Its place on the floor; neighbours stand 3 to 4 apart.
    pub x: f64,
    pub y: f64,
    /// None: the name of its kind.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<Words>,
    /// The name is said aloud, not written: there is no room for it.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub quiet: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mood: Option<Mood>,
    /// How many people stand there (1 to 9).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub people: Option<u8>,
    /// How many letters lie in a queue.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub items: Option<u8>,
    /// Another drawing than its kind's: a phone, a card, a clock. Empty: back to its own.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub glyph: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tone: Option<StoryColour>,
    /// Smaller or larger than usual (1).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<f64>,
    /// Drawn as its kind, but it stands for something else: it opens no card.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub no_card: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SceneWire {
    pub from: String,
    pub to: String,
    /// The corners it goes round, in order.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub via: Vec<[f64; 2]>,
    /// In use sometimes.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub dash: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub dim: bool,
}

/// What travels on a wire.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Travels {
    /// Requests there, answers back.
    Both,
    Ask,
    Answer,
    Fail,
    Copy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum Pace {
    Slow,
    Fast,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SceneFlow {
    pub from: String,
    pub to: String,
    /// A second; drawn against the scene's `full`.
    pub rate: f64,
    pub what: Travels,
    /// The other way along the wire.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub back: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pace: Option<Pace>,
    /// Large pieces: files, film.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub big: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tone: Option<StoryColour>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct TripStop {
    pub at: String,
    /// Seconds it stays there. None: a moment, or nothing at both ends.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stay: Option<f64>,
}

/// One traveller that goes from part to part, and stops at each.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SceneTrip {
    pub stops: Vec<TripStop>,
    /// Seconds before it sets out again.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rest: Option<f64>,
    /// Seconds of the trip already behind it when it is first seen.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start: Option<f64>,
    /// It never turns into an answer.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub one_way: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tone: Option<StoryColour>,
}

/// Requests in line on the wire `from` to `at`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SceneLine {
    pub at: String,
    pub from: String,
    pub n: u8,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SceneCall {
    pub at: String,
    pub text: Words,
    pub tone: Tone,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SceneState {
    pub id: String,
    pub parts: Vec<ScenePart>,
    pub wires: Vec<SceneWire>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub flows: Vec<SceneFlow>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub trips: Vec<SceneTrip>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub queues: Vec<SceneLine>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub calls: Vec<SceneCall>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Scene {
    pub id: String,
    /// The rate of its busiest wire.
    pub full: f64,
    pub states: Vec<SceneState>,
}

impl Scene {
    pub fn state(&self, id: &str) -> Option<&SceneState> {
        self.states.iter().find(|s| s.id == id)
    }
}

/// A number on a small card, ready to show.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Card {
    pub label: Words,
    pub value: Words,
    pub tone: Tone,
}

/// Where a page leads: ids of the Guide, lessons, practice, blueprints, decision guides, and
/// topics of KataBox (`learn:` ids).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Links {
    pub parts: Vec<ComponentKind>,
    pub lessons: Vec<String>,
    pub practice: Vec<String>,
    pub blueprints: Vec<String>,
    pub guides: Vec<String>,
    pub topics: Vec<String>,
    /// The topics with their titles; filled in when `content.db` is made.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub katabox: Vec<KataboxLink>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Predict {
    pub options: Vec<Words>,
    pub answer: usize,
    pub after: Words,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LessonStep {
    pub id: String,
    pub scene: String,
    pub title: Words,
    /// What the button of the step before says.
    pub short: Words,
    pub body: Words,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tip: Option<Words>,
    pub metrics: Vec<Card>,
    /// The state shown while its question is open.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ask: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub predict: Option<Predict>,
    /// The measured design it rests on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LessonQuestion {
    /// In a quick check: the lesson it asks about.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lesson: Option<String>,
    pub q: Words,
    pub options: Vec<Words>,
    pub answer: usize,
    pub why: Words,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SheetNumber {
    pub label: Words,
    pub value: Words,
    pub step: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SheetWatch {
    pub t: Words,
    pub step: String,
}

/// The cheat sheet of a lesson.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LessonSheet {
    pub scene: String,
    pub idea: Words,
    pub idea_step: String,
    pub numbers: Vec<SheetNumber>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub good_title: Option<Words>,
    pub good: Vec<Words>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bad_title: Option<Words>,
    pub bad: Vec<Words>,
    pub watch: Vec<SheetWatch>,
}

/// A design that was measured for a text, to open in the Sandbox. Built with the content.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Measured {
    pub id: String,
    pub design: Design,
    /// Requests a second at the peak, when the text has its own traffic; None: the Sandbox's.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub peak_rps: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Lesson {
    pub id: String,
    pub module: String,
    pub title: Words,
    pub line: Words,
    /// A product or a term everybody knows it by.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chip: Option<String>,
    pub minutes: u32,
    pub steps: Vec<LessonStep>,
    pub quiz: Vec<LessonQuestion>,
    pub sheet: LessonSheet,
    pub links: Links,
    pub scene: Scene,
    /// The measured designs its steps name; empty in the file, filled in when `content.db` is made.
    #[serde(default)]
    pub designs: Vec<Measured>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum TaskKind {
    /// Fix the incident.
    Fix,
    /// Find the weak point.
    Weak,
    /// Finish the design.
    Finish,
    /// The quick check of a module.
    Check,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum TaskVerdict {
    /// The one right answer.
    Fixed,
    Helps,
    /// It works, and costs too much.
    Costs,
    Same,
    Worse,
}

/// What a task shows before the answer, or once the weak point is found.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct TaskView {
    pub scene: String,
    pub body: Words,
    pub metrics: Vec<Card>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct TaskOption {
    /// None: the name of `part`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<Words>,
    /// The part that goes into the empty place.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<ComponentKind>,
    pub scene: String,
    pub verdict: TaskVerdict,
    pub metrics: Vec<Card>,
    pub after: Words,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Task {
    pub id: String,
    pub kind: TaskKind,
    pub module: String,
    pub title: Words,
    pub line: Words,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ask: Option<TaskView>,
    /// The part at fault, by its id in the scene.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<String>,
    /// Why it is not that one, for every other part.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wrong: Option<BTreeMap<String, Words>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub found: Option<TaskView>,
    #[serde(default)]
    pub options: Vec<TaskOption>,
    #[serde(default)]
    pub questions: Vec<LessonQuestion>,
    pub links: Links,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scene: Option<Scene>,
    #[serde(default)]
    pub designs: Vec<Measured>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct BlueprintSize {
    /// How many people: "100", "10K", "1M".
    pub at: String,
    pub scene: String,
    pub title: Words,
    pub body: Words,
    pub tip: Words,
    pub metrics: Vec<Card>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run: Option<String>,
}

/// One system at five sizes.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Blueprint {
    pub id: String,
    pub title: Words,
    pub line: Words,
    pub sizes: Vec<BlueprintSize>,
    pub links: Links,
    pub scene: Scene,
    #[serde(default)]
    pub designs: Vec<Measured>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LessonModule {
    pub id: String,
    pub title: Words,
    pub line: Words,
    pub lessons: Vec<String>,
}

/// One run of the simulator that a text quotes, with the numbers it gave (`content/lessons/runs/`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LessonRun {
    pub id: String,
    pub design: serde_json::Value,
    /// The Sandbox's own traffic…
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preset: Option<String>,
    /// …or any other, with the name its seed is made from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scenario: Option<Scenario>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
    /// Requests a second above which the run is sampled; 0 for never.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sample_cap: Option<f64>,
    /// Ask how much traffic the design holds instead.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limit: Option<RunLimit>,
    /// Look at these seconds too.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window: Option<[u32; 2]>,
    pub result: serde_json::Value,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RunLimit {
    pub p95_ms: f64,
    pub error_rate: f64,
}

/// The traffic a design was measured with, kept beside it so the Sandbox can play it again.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LessonTraffic {
    pub scenario: Scenario,
    pub seed: u64,
}

/// Everything Learn lists, without the pages themselves.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LessonIndex {
    pub modules: Vec<LessonModule>,
    /// In the order they are read.
    pub lessons: Vec<LessonEntry>,
    pub tasks: Vec<TaskEntry>,
    pub blueprints: Vec<BlueprintEntry>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct LessonEntry {
    pub id: String,
    pub module: String,
    pub title: Words,
    pub line: Words,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chip: Option<String>,
    pub minutes: u32,
    pub steps: u32,
    pub questions: u32,
    /// The kinds it is about.
    pub parts: Vec<ComponentKind>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct TaskEntry {
    pub id: String,
    pub kind: TaskKind,
    pub module: String,
    pub title: Words,
    pub line: Words,
    pub parts: Vec<ComponentKind>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct BlueprintEntry {
    pub id: String,
    pub title: Words,
    pub line: Words,
    pub parts: Vec<ComponentKind>,
}

/// The small picture on the card of a page.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Cover {
    /// The page it leads to.
    pub id: String,
    pub full: f64,
    pub state: SceneState,
}
