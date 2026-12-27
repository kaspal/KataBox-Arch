use super::*;

fn root() -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content")
}
fn shipped() -> (Lessons, Known) {
    (load_lessons(&root()).unwrap(), known(&root()).unwrap())
}

#[test]
fn the_shipped_lessons_are_valid_and_whole() {
    let (all, known) = shipped();
    assert_eq!(validate_lessons(&all, &known), []);
    assert_eq!(
        (all.lessons.len(), all.modules.len(), all.blueprints.len()),
        (80, 13, 16)
    );
    let of = |k| all.tasks.values().filter(|t| t.kind == k).count();
    assert_eq!(
        [
            TaskKind::Fix,
            TaskKind::Weak,
            TaskKind::Finish,
            TaskKind::Check
        ]
        .map(of),
        [20, 20, 15, 13]
    );
    assert_eq!(all.runs.values().map(Vec::len).sum::<usize>(), 905);
}

#[test]
fn faults_in_a_text_or_a_picture_are_said() {
    let (whole, known) = shipped();
    let says = |change: &dyn Fn(&mut Lessons), what: &str| {
        let mut all = whole.clone();
        change(&mut all);
        let issues = validate_lessons(&all, &known);
        assert!(
            issues.iter().any(|i| i.to_string().contains(what)),
            "{what}: {issues:?}"
        );
    };
    let caching =
        |f: fn(&mut Lesson)| move |all: &mut Lessons| f(all.lessons.get_mut("caching").unwrap());
    says(&caching(|l| l.steps[0].title.es = " ".into()), "no es text");
    says(
        &caching(|l| l.steps[1].body.en.push_str("{full.p50}")),
        "unfinished",
    );
    says(&caching(|l| l.steps[0].scene = "gone".into()), "no state");
    says(&caching(|l| l.steps[0].run = Some("gone".into())), "no run");
    says(&caching(|l| l.quiz[0].answer = 9), "is right");
    says(
        &caching(|l| l.links.lessons.push("gone".into())),
        "does not exist",
    );
    says(&caching(|l| l.sheet.idea_step = "gone".into()), "no step");
    says(&caching(|l| l.scene.states[0].wires.clear()), "has no wire");
    says(
        &caching(|l| {
            let c = l
                .scene
                .states
                .iter()
                .flat_map(|s| &s.calls)
                .next()
                .unwrap()
                .clone();
            l.scene.states[0].calls = vec![c; 4];
        }),
        "at most 3 fit",
    );
    says(
        &caching(|l| l.scene.states[0].parts[0].glyph = Some("unicorn".into())),
        "nobody can draw",
    );
    let task = |id: &'static str, f: fn(&mut Task)| {
        move |all: &mut Lessons| f(all.tasks.get_mut(id).unwrap())
    };
    says(
        &task("cache-stampede", |t| {
            for o in &mut t.options {
                o.verdict = TaskVerdict::Fixed;
            }
        }),
        "of them right",
    );
    says(
        &task("sync-email", |t| {
            t.wrong.as_mut().unwrap().pop_first();
        }),
        "why it is not each of the others",
    );
    says(
        &|all| {
            all.modules[0].lessons.pop();
        },
        "stands in no module",
    );
}

#[test]
fn an_unknown_word_in_a_file_is_refused() {
    let text = std::fs::read_to_string(root().join("lessons/lessons/caching.json")).unwrap();
    let odd = text.replacen("\"minutes\"", "\"minute\"", 1);
    assert!(serde_json::from_str::<Lesson>(&text).is_ok());
    assert!(serde_json::from_str::<Lesson>(&odd).is_err());
}

#[test]
fn pages_carry_their_designs_and_lists_their_pictures() {
    let (all, known) = shipped();
    let docs = lesson_docs(&all, &known.katabox, &ka_core::registry()).unwrap();
    let get = |kind: &str, id: &str| {
        &docs
            .iter()
            .find(|d| d.kind == kind && d.id == id)
            .unwrap_or_else(|| panic!("no {kind} {id}"))
            .json
    };
    let l: Lesson = serde_json::from_str(get("lesson", "caching")).unwrap();
    let named: BTreeSet<&String> = l.steps.iter().filter_map(|s| s.run.as_ref()).collect();
    assert_eq!(
        l.designs.iter().map(|d| &d.id).collect::<BTreeSet<_>>(),
        named
    );
    assert_eq!(l.designs[0].peak_rps, Some(1950.0));
    assert!(get("lesson_run", "caching/before").contains("\"key_space\""));
    let index: LessonIndex = serde_json::from_str(get("lesson_index", "all")).unwrap();
    assert_eq!(
        (index.lessons.len(), index.lessons[0].id.as_str()),
        (80, "one-request")
    );
    let covers = |list: &str| {
        serde_json::from_str::<Vec<Cover>>(get("lesson_covers", list))
            .unwrap()
            .len()
    };
    assert_eq!(
        ["modules", "more-people", "fix", "weak", "finish", "grow"].map(covers),
        [13, 7, 20, 20, 15, 16]
    );
}

#[test]
fn numbers_are_rounded_as_they_were_stored() {
    let cases = [
        (1952.5, 1953.0),
        (0.000_523_64, 0.000_523_6),
        (99_995.0, 100_000.0),
        (281.04, 281.0),
        (-1.0005, -1.0),
        (0.0, 0.0),
        (f64::NEG_INFINITY, 0.0),
    ];
    for (v, want) in cases {
        assert_eq!(round4(v), want, "{v}");
    }
}

/// A few of the 905; `ka-pack lessons --check-runs` measures them all.
#[test]
fn stored_runs_repeat() {
    let (all, _) = shipped();
    let some = Lessons {
        runs: ["caching", "task-cache-stampede"]
            .iter()
            .map(|k| (k.to_string(), all.runs[*k].clone()))
            .collect(),
        ..Lessons::default()
    };
    let (same, issues) = check_runs(&some, &ka_core::registry());
    assert_eq!(issues, []);
    assert!(same > 5);
    let mut off = some.clone();
    off.runs.get_mut("caching").unwrap()[0].result["p50"] = json!(1.0);
    let (_, issues) = check_runs(&off, &ka_core::registry());
    assert!(issues[0].message.contains("before.p50"), "{issues:?}");
}
