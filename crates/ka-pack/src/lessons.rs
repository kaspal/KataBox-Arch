//! Lessons, practice and growing systems (`content/lessons/`, ADR 0040). The files are made by
//! `scripts/sync-lessons.mjs` from KataBox Mobile; here they are read strictly, checked, put into
//! `content.db`, and every number they quote is measured again with this repository's simulator.
//!
//! What must hold: every link and every id resolves, one answer is right, both languages are
//! there, and each picture names only parts and wires it has.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use ka_core::Registry;
use ka_core::crosslinks::KataboxIds;
use ka_core::lessons::*;
use ka_core::registry::ComponentKind;
use ka_sim::sandbox::{SANDBOX_SEED, SandboxPreset, sandbox_scenario};
use ka_sim::{SimOptions, find_limit, simulate};
use ka_store::DocRow;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

use crate::{Issue, issue, on_threads};

/// Drawings a part may have instead of its kind's (`apps/desktop/src/flow/glyphs.ts` draws them).
pub const GLYPHS: [&str; 38] = [
    "ask", "badge", "bolt", "box", "browser", "card", "cells", "chip", "clock", "columns",
    "device", "door", "dots", "drop", "film", "gauge", "gear", "globe", "key", "lanes", "lens",
    "lock", "mail", "mast", "notes", "office", "phone", "plug", "pulse", "server", "signs",
    "sliders", "sockets", "split", "stack", "table", "votes", "waves",
];

#[derive(Debug, Clone, Default)]
pub struct Lessons {
    pub modules: Vec<LessonModule>,
    pub lessons: BTreeMap<String, Lesson>,
    pub tasks: BTreeMap<String, Task>,
    pub blueprints: BTreeMap<String, Blueprint>,
    /// By the name of the file: a lesson's id, `task-<id>`, `blueprint-<id>`.
    pub runs: BTreeMap<String, Vec<LessonRun>>,
}

fn read<T: DeserializeOwned>(root: &Path, rel: &str) -> Result<T, Issue> {
    let text = std::fs::read_to_string(root.join(rel)).map_err(|e| issue(rel, e.to_string()))?;
    serde_json::from_str(&text).map_err(|e| issue(rel, e.to_string()))
}

fn folder<T: DeserializeOwned>(
    root: &Path,
    name: &str,
    issues: &mut Vec<Issue>,
) -> BTreeMap<String, T> {
    let mut out = BTreeMap::new();
    let entries = match std::fs::read_dir(root.join("lessons").join(name)) {
        Ok(e) => e,
        Err(e) => {
            issues.push(issue(format!("lessons/{name}"), e.to_string()));
            return out;
        }
    };
    for e in entries.flatten() {
        let file = e.file_name().to_string_lossy().into_owned();
        let Some(id) = file.strip_suffix(".json") else {
            issues.push(issue(format!("lessons/{name}/{file}"), "not a .json file"));
            continue;
        };
        match read(root, &format!("lessons/{name}/{file}")) {
            Ok(x) => {
                out.insert(id.to_string(), x);
            }
            Err(i) => issues.push(i),
        }
    }
    out
}

/// Everything under `content/lessons/`; nothing when the folder is not there (a small test pack).
pub fn load_lessons(root: &Path) -> Result<Lessons, Vec<Issue>> {
    if !root.join("lessons").exists() {
        return Ok(Lessons::default());
    }
    let mut issues = Vec::new();
    let out = Lessons {
        modules: read(root, "lessons/modules.json").unwrap_or_else(|i| {
            issues.push(i);
            Vec::new()
        }),
        lessons: folder(root, "lessons", &mut issues),
        tasks: folder(root, "tasks", &mut issues),
        blueprints: folder(root, "blueprints", &mut issues),
        runs: folder(root, "runs", &mut issues),
    };
    if issues.is_empty() {
        Ok(out)
    } else {
        issues.sort_by(|a, b| a.path.cmp(&b.path));
        Err(issues)
    }
}

/// Ids outside this folder that a page may lead to.
pub struct Known {
    pub guides: BTreeSet<String>,
    /// KataBox topics (`katabox-ids.toml`).
    pub katabox: KataboxIds,
}

pub fn known(root: &Path) -> Result<Known, Vec<Issue>> {
    let ids = std::fs::read_to_string(root.join("katabox-ids.toml")).unwrap_or_default();
    Ok(Known {
        guides: crate::decide::load_decide(root)?
            .into_iter()
            .map(|f| f.flow.id)
            .collect(),
        katabox: toml::from_str(&ids)
            .map_err(|e| vec![issue("katabox-ids.toml", e.to_string())])?,
    })
}

struct Check<'a> {
    all: &'a Lessons,
    known: &'a Known,
    path: String,
    issues: Vec<Issue>,
}

impl Check<'_> {
    fn say(&mut self, what: impl Into<String>) {
        self.issues.push(issue(self.path.clone(), what.into()));
    }

    fn words(&mut self, w: &Words, at: &str) {
        for (lang, t) in [("en", &w.en), ("es", &w.es)] {
            if t.trim().is_empty() {
                self.say(format!("{at}: no {lang} text"));
            }
            if t.contains(['{', '}']) || t.contains(crate::TODO_MARKER) {
                self.say(format!("{at}: unfinished {lang} text \"{t}\""));
            }
        }
    }

    fn cards(&mut self, cards: &[Card], at: &str) {
        if cards.len() > 3 {
            self.say(format!("{at}: {} cards, at most 3 fit", cards.len()));
        }
        for c in cards {
            self.words(&c.label, &format!("{at}, a card"));
            self.words(&c.value, &format!("{at}, a card"));
        }
    }

    fn state(&mut self, scene: &Scene, id: &str, at: &str) {
        if scene.state(id).is_none() {
            self.say(format!("{at}: the scene has no state \"{id}\""));
        }
    }

    fn run(&mut self, key: &str, run: Option<&String>, at: &str) {
        let Some(id) = run else { return };
        if !self
            .all
            .runs
            .get(key)
            .is_some_and(|r| r.iter().any(|x| x.id == *id))
        {
            self.say(format!("{at}: no run \"{id}\" in runs/{key}.json"));
        }
    }

    fn links(&mut self, l: &Links) {
        let (all, known) = (self.all, self.known);
        let gone = l
            .lessons
            .iter()
            .filter(|x| !all.lessons.contains_key(*x))
            .chain(l.practice.iter().filter(|x| !all.tasks.contains_key(*x)))
            .chain(
                l.blueprints
                    .iter()
                    .filter(|x| !all.blueprints.contains_key(*x)),
            )
            .chain(l.guides.iter().filter(|x| !known.guides.contains(*x)))
            .chain(
                l.topics
                    .iter()
                    .filter(|x| known.katabox.resolve(x).is_none()),
            );
        for x in gone.cloned().collect::<Vec<_>>() {
            self.say(format!("a link to \"{x}\", which does not exist"));
        }
    }

    fn question(&mut self, q: &LessonQuestion, at: &str) {
        self.words(&q.q, at);
        self.words(&q.why, at);
        for o in &q.options {
            self.words(o, at);
        }
        self.answer(q.options.len(), q.answer, at);
    }

    fn answer(&mut self, options: usize, answer: usize, at: &str) {
        if !(2..=4).contains(&options) || answer >= options {
            self.say(format!(
                "{at}: {options} options, and number {answer} is right"
            ));
        }
    }

    fn scene(&mut self, scene: &Scene, used: &BTreeSet<&str>) {
        let mut ids = BTreeSet::new();
        if scene.full <= 0.0 {
            self.say("the scene has no traffic to measure the rest against");
        }
        for s in &scene.states {
            let at = format!("scene {}", s.id);
            if !ids.insert(&s.id) {
                self.say(format!("{at}: twice"));
            }
            if !used.contains(s.id.as_str()) {
                self.say(format!("{at}: no text shows it"));
            }
            let parts: BTreeSet<&str> = s.parts.iter().map(|p| p.id.as_str()).collect();
            if parts.len() != s.parts.len() || parts.is_empty() {
                self.say(format!("{at}: a part is there twice, or none is"));
            }
            for p in &s.parts {
                if let Some(n) = &p.name {
                    self.words(n, &format!("{at}, the part {}", p.id));
                }
                if p.people.is_some_and(|n| !(0..=9).contains(&n)) {
                    self.say(format!("{at}: {} has a crowd of {:?}", p.id, p.people));
                }
                if let Some(g) = &p.glyph
                    && !g.is_empty()
                    && !GLYPHS.contains(&g.as_str())
                {
                    self.say(format!("{at}: nobody can draw \"{g}\""));
                }
            }
            let wires: BTreeSet<(&str, &str)> = s
                .wires
                .iter()
                .map(|w| (w.from.as_str(), w.to.as_str()))
                .collect();
            let missing = |x: &str| !parts.contains(x);
            for w in &s.wires {
                if missing(&w.from) || missing(&w.to) || w.from == w.to {
                    self.say(format!(
                        "{at}: the wire {}-{} needs both its parts",
                        w.from, w.to
                    ));
                }
            }
            for f in &s.flows {
                if !wires.contains(&(f.from.as_str(), f.to.as_str())) || f.rate <= 0.0 {
                    self.say(format!(
                        "{at}: traffic from {} to {} has no wire",
                        f.from, f.to
                    ));
                }
            }
            for t in &s.trips {
                if t.stops.len() < 2 {
                    self.say(format!("{at}: a trip goes nowhere"));
                }
                for w in t.stops.windows(2) {
                    let (a, b) = (w[0].at.as_str(), w[1].at.as_str());
                    if !wires.contains(&(a, b)) && !wires.contains(&(b, a)) {
                        self.say(format!("{at}: a trip from {a} to {b} has no wire"));
                    }
                }
            }
            for q in &s.queues {
                if !wires.contains(&(q.from.as_str(), q.at.as_str())) || q.n == 0 {
                    self.say(format!("{at}: nobody can wait at {} from {}", q.at, q.from));
                }
            }
            if s.calls.len() > 3 {
                self.say(format!("{at}: {} callouts, at most 3 fit", s.calls.len()));
            }
            for c in &s.calls {
                self.words(&c.text, &format!("{at}, a callout"));
                if missing(&c.at) {
                    self.say(format!("{at}: a callout at {}, which is not there", c.at));
                }
            }
        }
    }

    fn lesson(&mut self, l: &Lesson) {
        let steps: BTreeSet<&str> = l.steps.iter().map(|s| s.id.as_str()).collect();
        if steps.len() != l.steps.len() || !(4..=10).contains(&l.steps.len()) {
            self.say(format!("{} steps, or one is there twice", l.steps.len()));
        }
        self.words(&l.title, "title");
        self.words(&l.line, "line");
        let mut used = BTreeSet::from([l.sheet.scene.as_str()]);
        let mut asks = 0;
        for s in &l.steps {
            let at = format!("step {}", s.id);
            used.insert(&s.scene);
            self.state(&l.scene, &s.scene, &at);
            if let Some(a) = &s.ask {
                used.insert(a);
                self.state(&l.scene, a, &at);
            }
            for w in [&s.title, &s.short, &s.body].into_iter().chain(&s.tip) {
                self.words(w, &at);
            }
            self.cards(&s.metrics, &at);
            if let Some(p) = &s.predict {
                asks += 1;
                self.answer(p.options.len(), p.answer, &at);
                for w in p.options.iter().chain([&p.after]) {
                    self.words(w, &at);
                }
            }
            self.run(&l.id, s.run.as_ref(), &at);
        }
        if asks == 0 {
            self.say("no step asks anything");
        }
        if l.quiz.is_empty() {
            self.say("no quiz");
        }
        for (n, q) in l.quiz.iter().enumerate() {
            self.question(q, &format!("quiz {}", n + 1));
        }
        let s = &l.sheet;
        self.state(&l.scene, &s.scene, "cheat sheet");
        for w in [&s.idea]
            .into_iter()
            .chain(&s.good_title)
            .chain(&s.bad_title)
            .chain(&s.good)
            .chain(&s.bad)
            .chain(s.watch.iter().map(|w| &w.t))
            .chain(s.numbers.iter().flat_map(|n| [&n.label, &n.value]))
        {
            self.words(w, "cheat sheet");
        }
        for step in [&s.idea_step]
            .into_iter()
            .chain(s.watch.iter().map(|w| &w.step))
            .chain(s.numbers.iter().map(|n| &n.step))
        {
            if !steps.contains(step.as_str()) {
                self.say(format!("cheat sheet: there is no step \"{step}\""));
            }
        }
        self.links(&l.links);
        self.scene(&l.scene, &used);
    }

    fn task(&mut self, t: &Task) {
        self.words(&t.title, "title");
        self.words(&t.line, "line");
        self.links(&t.links);
        if !self.all.modules.iter().any(|m| m.id == t.module) {
            self.say(format!("no module \"{}\"", t.module));
        }
        for (n, q) in t.questions.iter().enumerate() {
            let at = format!("question {}", n + 1);
            self.question(q, &at);
            if !q
                .lesson
                .as_ref()
                .is_some_and(|l| self.all.lessons.contains_key(l))
            {
                self.say(format!("{at}: about no lesson"));
            }
        }
        if t.kind == TaskKind::Check {
            if t.questions.len() != 8 || t.scene.is_some() || !t.options.is_empty() {
                self.say("a quick check is eight questions and nothing else");
            }
            return;
        }
        let (Some(ask), Some(scene)) = (&t.ask, &t.scene) else {
            self.say("no question, or no scene");
            return;
        };
        let key = format!("task-{}", t.id);
        let mut used = BTreeSet::new();
        for (v, at) in [(Some(ask), "ask"), (t.found.as_ref(), "found")] {
            let Some(v) = v else { continue };
            used.insert(v.scene.as_str());
            self.state(scene, &v.scene, at);
            self.words(&v.body, at);
            self.cards(&v.metrics, at);
            self.run(&key, v.run.as_ref(), at);
        }
        for (n, o) in t.options.iter().enumerate() {
            let at = format!("option {}", n + 1);
            used.insert(&o.scene);
            self.state(scene, &o.scene, &at);
            self.words(&o.after, &at);
            if let Some(w) = &o.text {
                self.words(w, &at);
            }
            self.cards(&o.metrics, &at);
            self.run(&key, o.run.as_ref(), &at);
            if o.text.is_none() && o.part.is_none() {
                self.say(format!("{at}: it has no name"));
            }
            if (t.kind == TaskKind::Finish) != o.part.is_some() {
                self.say(format!("{at}: only a design to finish takes parts"));
            }
        }
        let right = t
            .options
            .iter()
            .filter(|o| o.verdict == TaskVerdict::Fixed)
            .count();
        if !(3..=4).contains(&t.options.len()) || right != 1 {
            self.say(format!(
                "{} options, {right} of them right",
                t.options.len()
            ));
        }
        if let Some(start) = scene.state(&ask.scene) {
            let slots = start.parts.iter().filter(|p| p.kind.is_none()).count();
            if (t.kind == TaskKind::Finish) != (slots == 1) {
                self.say(format!("{slots} empty places in the first picture"));
            }
            if t.kind == TaskKind::Weak {
                let wrong = t.wrong.clone().unwrap_or_default();
                for w in wrong.values() {
                    self.words(w, "wrong");
                }
                let said: BTreeSet<&str> = wrong
                    .keys()
                    .map(String::as_str)
                    .chain(t.part.as_deref())
                    .collect();
                let there: BTreeSet<&str> = start.parts.iter().map(|p| p.id.as_str()).collect();
                if said != there || t.found.is_none() || t.part.is_none() {
                    self.say("a weak point needs its part, what was found, and why it is not each of the others");
                }
            } else if t.part.is_some() || t.wrong.is_some() || t.found.is_some() {
                self.say("only a weak point is found");
            }
        }
        self.scene(scene, &used);
    }

    fn blueprint(&mut self, b: &Blueprint) {
        self.words(&b.title, "title");
        self.words(&b.line, "line");
        self.links(&b.links);
        if b.sizes.len() != 5 {
            self.say(format!("{} sizes, not five", b.sizes.len()));
        }
        let key = format!("blueprint-{}", b.id);
        for s in &b.sizes {
            for w in [&s.title, &s.body, &s.tip] {
                self.words(w, &s.at);
            }
            self.cards(&s.metrics, &s.at);
            self.state(&b.scene, &s.scene, &s.at);
            self.run(&key, s.run.as_ref(), &s.at);
        }
        self.scene(
            &b.scene,
            &b.sizes.iter().map(|s| s.scene.as_str()).collect(),
        );
    }
}

pub fn validate_lessons(all: &Lessons, known: &Known) -> Vec<Issue> {
    let mut c = Check {
        all,
        known,
        path: "lessons/modules.json".into(),
        issues: Vec::new(),
    };
    let mut placed = BTreeSet::new();
    for m in &all.modules {
        c.words(&m.title, &m.id);
        c.words(&m.line, &m.id);
        for l in &m.lessons {
            if !placed.insert(l.as_str()) {
                c.say(format!("\"{l}\" stands in two modules"));
            }
            if all.lessons.get(l).is_none_or(|x| x.module != m.id) {
                c.say(format!("{}: \"{l}\" is not a lesson of this module", m.id));
            }
        }
        let checks = all
            .tasks
            .values()
            .filter(|t| t.kind == TaskKind::Check && t.module == m.id);
        if checks.count() != 1 {
            c.say(format!("{}: a module ends with one quick check", m.id));
        }
    }
    for id in all.lessons.keys() {
        if !placed.contains(id.as_str()) {
            c.say(format!("\"{id}\" stands in no module"));
        }
    }
    let named = |c: &mut Check, folder: &str, file: &str, id: &str| {
        c.path = format!("lessons/{folder}/{file}.json");
        if file != id {
            c.say(format!("its id is \"{id}\""));
        }
    };
    for (file, l) in &all.lessons {
        named(&mut c, "lessons", file, &l.id);
        c.lesson(l);
    }
    for (file, t) in &all.tasks {
        named(&mut c, "tasks", file, &t.id);
        c.task(t);
    }
    for (file, b) in &all.blueprints {
        named(&mut c, "blueprints", file, &b.id);
        c.blueprint(b);
    }
    c.issues
}

// For content.db ----------------------------------------------------------------------------

fn design_of(run: &LessonRun, registry: &Registry) -> Result<ka_core::Design, String> {
    ka_core::kbarch::parse(run.design.to_string().as_bytes(), registry).map_err(|e| e.message)
}

fn scenario_of(
    run: &LessonRun,
    design: &ka_core::Design,
    registry: &Registry,
) -> Result<ka_core::scenario::Scenario, String> {
    match (&run.scenario, &run.preset) {
        (Some(s), None) => Ok(s.clone()),
        (None, Some(p)) => {
            let preset: SandboxPreset =
                serde_json::from_value(json!(p)).map_err(|e| e.to_string())?;
            sandbox_scenario(design, registry, preset).map_err(|e| e.to_string())
        }
        _ => Err("a run needs either a preset or a scenario".into()),
    }
}

fn seed_of(run: &LessonRun) -> u64 {
    let key = run.key.as_ref();
    key.map_or(SANDBOX_SEED, |k| ka_core::rng::fnv64(k.as_bytes()))
}

fn sampling(run: &LessonRun) -> SimOptions {
    match run.sample_cap {
        None => SimOptions::default(),
        Some(c) => SimOptions {
            sample_cap: if c == 0.0 { f64::INFINITY } else { c },
        },
    }
}

fn row(kind: &str, id: &str, x: &impl serde::Serialize) -> Result<DocRow, String> {
    Ok(DocRow {
        kind: kind.into(),
        id: id.into(),
        json: serde_json::to_string(x).map_err(|e| format!("{kind} {id}: {e}"))?,
    })
}

/// The rows of `content.db`: each page with the designs its steps rest on, the traffic of those
/// designs (`lesson_run`), a light index of everything, and one picture per page for the lists.
pub fn lesson_docs(
    all: &Lessons,
    katabox: &KataboxIds,
    registry: &Registry,
) -> Result<Vec<DocRow>, String> {
    if all.modules.is_empty() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    let mut designs = |key: &str, names: Vec<Option<&String>>| -> Result<Vec<Measured>, String> {
        let names: BTreeSet<&String> = names.into_iter().flatten().collect();
        let runs = all.runs.get(key).map(Vec::as_slice).unwrap_or_default();
        let mut found = Vec::new();
        for r in runs.iter().filter(|r| names.contains(&r.id)) {
            let design = design_of(r, registry).map_err(|e| format!("runs/{key} {}: {e}", r.id))?;
            out.push(row(
                "lesson_run",
                &format!("{key}/{}", r.id),
                &LessonTraffic {
                    scenario: scenario_of(r, &design, registry)
                        .map_err(|e| format!("runs/{key} {}: {e}", r.id))?,
                    seed: seed_of(r),
                },
            )?);
            found.push(Measured {
                id: r.id.clone(),
                design,
                peak_rps: r.scenario.as_ref().map(|s| s.peak_rps),
            });
        }
        Ok(found)
    };
    let mut pages = Vec::new();
    let outside = |l: &mut Links| {
        l.katabox = l.topics.iter().filter_map(|t| katabox.resolve(t)).collect();
    };
    for l in all.lessons.values() {
        let mut l = l.clone();
        outside(&mut l.links);
        l.designs = designs(&l.id, l.steps.iter().map(|s| s.run.as_ref()).collect())?;
        pages.push(row("lesson", &l.id, &l)?);
    }
    for t in all.tasks.values() {
        let mut t = t.clone();
        let views = [&t.ask, &t.found].into_iter().flatten().map(|v| &v.run);
        let names = views.chain(t.options.iter().map(|o| &o.run));
        outside(&mut t.links);
        t.designs = designs(
            &format!("task-{}", t.id),
            names.map(Option::as_ref).collect(),
        )?;
        pages.push(row("task", &t.id, &t)?);
    }
    for b in all.blueprints.values() {
        let mut b = b.clone();
        outside(&mut b.links);
        b.designs = designs(
            &format!("blueprint-{}", b.id),
            b.sizes.iter().map(|s| s.run.as_ref()).collect(),
        )?;
        pages.push(row("blueprint", &b.id, &b)?);
    }
    out.append(&mut pages);
    out.push(row("lesson_index", "all", &index_of(all))?);
    for (list, covers) in covers_of(all) {
        out.push(row("lesson_covers", &list, &covers)?);
    }
    Ok(out)
}

/// The tasks in the order their modules are read.
fn tasks_in_order(all: &Lessons) -> impl Iterator<Item = &Task> {
    let place = |t: &Task| all.modules.iter().position(|m| m.id == t.module);
    let mut tasks: Vec<&Task> = all.tasks.values().collect();
    tasks.sort_by_key(|t| place(t));
    tasks.into_iter()
}

pub fn index_of(all: &Lessons) -> LessonIndex {
    LessonIndex {
        modules: all.modules.clone(),
        lessons: all
            .modules
            .iter()
            .flat_map(|m| &m.lessons)
            .filter_map(|id| all.lessons.get(id))
            .map(|l| LessonEntry {
                id: l.id.clone(),
                module: l.module.clone(),
                title: l.title.clone(),
                line: l.line.clone(),
                chip: l.chip.clone(),
                minutes: l.minutes,
                steps: l.steps.len() as u32,
                questions: l.quiz.len() as u32,
                parts: l.links.parts.clone(),
            })
            .collect(),
        tasks: tasks_in_order(all)
            .map(|t| TaskEntry {
                id: t.id.clone(),
                kind: t.kind,
                module: t.module.clone(),
                title: t.title.clone(),
                line: t.line.clone(),
                parts: t.links.parts.clone(),
            })
            .collect(),
        blueprints: all
            .blueprints
            .values()
            .map(|b| BlueprintEntry {
                id: b.id.clone(),
                title: b.title.clone(),
                line: b.line.clone(),
                parts: b.links.parts.clone(),
            })
            .collect(),
    }
}

/// One picture for every card of a list, by the list's name: the lessons of a module, the first
/// lesson of each module (`modules`), each kind of task, the blueprints.
fn covers_of(all: &Lessons) -> BTreeMap<String, Vec<Cover>> {
    let mut out: BTreeMap<String, Vec<Cover>> = BTreeMap::new();
    let mut add = |list: &str, id: &str, scene: &Scene, state: &str| {
        if let Some(s) = scene.state(state) {
            out.entry(list.into()).or_default().push(Cover {
                id: id.into(),
                full: scene.full,
                state: s.clone(),
            });
        }
    };
    for m in &all.modules {
        for id in &m.lessons {
            if let Some(l) = all.lessons.get(id) {
                add(&m.id, id, &l.scene, &l.sheet.scene);
            }
        }
        // The module's own picture: its richest one still small enough for a card.
        let best = m
            .lessons
            .iter()
            .filter_map(|id| all.lessons.get(id))
            .filter_map(|l| Some((l, l.scene.state(&l.sheet.scene)?.parts.len())))
            .filter(|(_, n)| *n <= 6)
            .max_by_key(|(_, n)| *n)
            .map(|(l, _)| l)
            .or_else(|| m.lessons.first().and_then(|id| all.lessons.get(id)));
        if let Some(l) = best {
            add("modules", &m.id, &l.scene, &l.sheet.scene);
        }
    }
    for t in all.tasks.values() {
        if let (Some(ask), Some(scene)) = (&t.ask, &t.scene) {
            let list = match t.kind {
                TaskKind::Fix => "fix",
                TaskKind::Weak => "weak",
                TaskKind::Finish => "finish",
                TaskKind::Check => continue,
            };
            add(list, &t.id, scene, &ask.scene);
        }
    }
    for b in all.blueprints.values() {
        if let Some(s) = b.sizes.get(2) {
            add("grow", &b.id, &b.scene, &s.scene);
        }
    }
    out
}

/// The kinds a lesson teaches something about, for the Guide.
pub fn kinds_taught(all: &Lessons) -> BTreeSet<ComponentKind> {
    all.lessons
        .values()
        .flat_map(|l| l.links.parts.iter().copied())
        .collect()
}

// The numbers, measured again ----------------------------------------------------------------

/// As `Number(v.toPrecision(4))` in JavaScript, which wrote the stored numbers: four significant
/// digits, a tie away from zero.
fn round4(v: f64) -> f64 {
    if v == 0.0 || !v.is_finite() {
        return 0.0;
    }
    // Enough digits to see a tie as it is.
    let text = format!("{:.60e}", v.abs());
    let (digits, exp) = text.split_once('e').expect("an exponent");
    let digits: String = digits.chars().filter(char::is_ascii_digit).collect();
    let head: u32 = digits[..4].parse().expect("digits");
    let head = head + u32::from(digits.as_bytes()[4] >= b'5');
    let exp: i32 = exp.parse().expect("an exponent");
    let out: f64 = format!("{head}e{}", exp - 3).parse().expect("a number");
    out.copysign(v)
}

fn num(v: &Value, key: &str) -> f64 {
    v[key].as_f64().unwrap_or(0.0)
}

fn waits(v: &Value) -> Option<Value> {
    v.is_object().then(|| {
        json!({ "p50": round4(num(v, "p50_ms")), "p95": round4(num(v, "p95_ms")), "p99": round4(num(v, "p99_ms")) })
    })
}

/// The numbers a text may quote of a run, as KataBox Mobile keeps them.
fn numbers_of(r: &Value, window: Option<[u32; 2]>) -> Value {
    if r.get("limit_rps").is_some() {
        return json!({
            "limit_rps": round4(num(r, "limit_rps")), "times": round4(num(r, "multiplier")),
            "beyond": r["beyond_ceiling"], "first": r["first_failure"]["node"],
        });
    }
    let list = |v: &Value| v.as_array().cloned().unwrap_or_default();
    let mut out = waits(&r["latency"])
        .and_then(|w| w.as_object().cloned())
        .unwrap_or_default();
    out.insert("errors".into(), json!(round4(num(r, "error_rate"))));
    out.insert("rps".into(), json!(round4(num(r, "throughput_rps"))));
    out.insert("cost".into(), json!(round4(num(r, "cost_month"))));
    for k in [
        "lost",
        "dead_lettered",
        "retried",
        "stale_rate",
        "shed",
        "conflicts",
        "conn_drops",
        "connected_min",
        "rate_limited",
        "late_rate",
        "duplicates",
        "tasks_retried",
        "residency_violations",
    ] {
        if num(r, k) != 0.0 {
            out.insert(k.into(), json!(round4(num(r, k))));
        }
    }
    if let Some(w) = waits(&r["completion"]) {
        out.insert("done".into(), w);
    }
    if let Some(w) = waits(&r["ttft"]) {
        out.insert("first_token".into(), w);
    }
    let jobs = list(&r["jobs"]);
    if !jobs.is_empty() {
        let done = jobs.iter().map(|j| j["completion_s"].as_f64().map(round4));
        out.insert("jobs".into(), json!(done.collect::<Vec<_>>()));
    }
    let name = |v: &Value| v["id"].as_str().unwrap_or_default().to_string();
    let types = list(&r["per_type"]);
    if types.len() > 1 {
        let each = types.iter().map(|t| {
            let mut w = waits(&t["latency"])
                .and_then(|w| w.as_object().cloned())
                .unwrap_or_default();
            let n = num(t, "requests");
            let errors = if n == 0.0 { 0.0 } else { num(t, "errors") / n };
            w.insert("errors".into(), json!(round4(errors)));
            w.insert("requests".into(), json!(round4(n)));
            (name(t), Value::Object(w))
        });
        out.insert("types".into(), Value::Object(each.collect()));
    }
    let nodes = list(&r["nodes"]);
    let seconds = num(r, "duration_s");
    let parts = nodes.iter().map(|n| {
        let x = json!({
            "busy": round4(num(n, "utilisation")), "queue": round4(num(n, "max_queue")),
            "drops": round4(num(n, "drops")), "rps": round4(num(n, "served") / seconds),
            "cost": round4(num(n, "cost_month")),
        });
        (name(n), x)
    });
    out.insert("parts".into(), Value::Object(parts.collect()));
    if let Some([a, b]) = window {
        let s: Vec<Value> = list(&r["series"])
            .into_iter()
            .filter(|x| num(x, "t") >= f64::from(a) && num(x, "t") < f64::from(b))
            .collect();
        let sum = |k: &str| s.iter().fold(0.0, |v, x| v + num(x, k));
        let cut = |n: &Value, k: &str| -> Vec<f64> {
            list(&n[k])
                .iter()
                .skip(a as usize)
                .take((b - a) as usize)
                .map(|x| x.as_f64().unwrap_or(0.0))
                .collect()
        };
        let parts = nodes.iter().map(|n| {
            let (busy, queue, drops) = (
                cut(n, "util_series"),
                cut(n, "queue_series"),
                cut(n, "drop_series"),
            );
            let total = |l: &[f64]| l.iter().fold(0.0, |v, x| v + x);
            let mean = if busy.is_empty() {
                0.0
            } else {
                total(&busy) / busy.len() as f64
            };
            let x = json!({
                "busy": round4(mean), "queue": round4(queue.iter().copied().fold(0.0, f64::max)),
                "drops": round4(total(&drops)),
            });
            (name(n), x)
        });
        let parts: Map<String, Value> = parts.collect();
        let worst = s
            .iter()
            .map(|x| num(x, "p95_ms"))
            .fold(f64::NEG_INFINITY, f64::max);
        out.insert(
            "window".into(),
            json!({
                "errors": round4(sum("errors") / (sum("ok") + sum("errors")).max(1.0)),
                "p95": round4(worst), "rps": round4(sum("requests") / f64::from(b - a)), "parts": parts,
            }),
        );
    }
    Value::Object(out)
}

/// The first place where two answers differ, numbers compared as numbers.
fn differs(at: &str, was: &Value, now: &Value) -> Option<String> {
    match (was, now) {
        (Value::Object(a), Value::Object(b)) => a.keys().chain(b.keys()).find_map(|k| {
            let none = Value::Null;
            let (x, y) = (a.get(k).unwrap_or(&none), b.get(k).unwrap_or(&none));
            differs(&format!("{at}.{k}"), x, y)
        }),
        (Value::Array(a), Value::Array(b)) if a.len() == b.len() => a
            .iter()
            .zip(b)
            .enumerate()
            .find_map(|(i, (x, y))| differs(&format!("{at}.{i}"), x, y)),
        (Value::Number(a), Value::Number(b)) if a.as_f64() == b.as_f64() => None,
        (a, b) if a == b => None,
        (a, b) => Some(format!("{at}: stored {a}, now {b}")),
    }
}

/// Runs one stored job again; what the simulator says now, rounded as it was stored.
pub fn measure(run: &LessonRun, registry: &Registry) -> Result<Value, String> {
    let design = design_of(run, registry)?;
    let scenario = scenario_of(run, &design, registry)?;
    let seed = seed_of(run);
    let result = if let Some(l) = run.limit {
        let limits = ka_sim::Limits {
            p95_ms: l.p95_ms,
            error_rate: l.error_rate,
        };
        serde_json::to_value(
            find_limit(&design, registry, &scenario, seed, limits).map_err(|e| e.to_string())?,
        )
    } else {
        serde_json::to_value(
            simulate(&design, registry, &scenario, seed, &sampling(run))
                .map_err(|e| e.to_string())?,
        )
    }
    .map_err(|e| e.to_string())?;
    Ok(numbers_of(&result, run.window))
}

/// Measures every stored run again. How many agree, and what does not.
pub fn check_runs(all: &Lessons, registry: &Registry) -> (usize, Vec<Issue>) {
    let jobs: Vec<(&String, &LessonRun)> = all
        .runs
        .iter()
        .flat_map(|(k, l)| l.iter().map(move |r| (k, r)))
        .collect();
    let issues: Vec<Issue> = on_threads(&jobs, |(key, run)| {
        let wrong = match measure(run, registry) {
            Ok(now) => differs(&run.id, &run.result, &now),
            Err(e) => Some(format!("{}: {e}", run.id)),
        };
        wrong.map(|m| issue(format!("lessons/runs/{key}.json"), m))
    })
    .into_iter()
    .flatten()
    .collect();
    (jobs.len() - issues.len(), issues)
}

#[cfg(test)]
#[path = "lessons_tests.rs"]
mod tests;
