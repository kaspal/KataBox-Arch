//! ka-pack: loading, structural validation, building content.db.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use ka_core::{
    ComponentKind as K, Design, Edge, Flavour, Node, Point, PropValue, Protocol, registry,
};
use ka_pack::problems::parse_hints;
use ka_pack::{build_content, load_problems, scaffold, validate_problems, write_db};

fn temp(name: &str) -> PathBuf {
    static N: AtomicU32 = AtomicU32::new(0);
    let dir = std::env::temp_dir().join(format!(
        "ka-pack-{name}-{}-{}",
        std::process::id(),
        N.fetch_add(1, Ordering::Relaxed)
    ));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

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

fn design(id: &str, app_instances: f64) -> Design {
    let mut d = Design::empty(id, id);
    d.nodes = vec![
        node("client", K::Client, Flavour::Web, &[]),
        node("app", K::App, Flavour::Go, &[("instances", app_instances)]),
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

const TOML: &str = r#"
id = "demo"
number = 1
set = 1
difficulty = "easy"
title = "Demo"
title_es = "Demostración"
teaches = "Scaling out"
teaches_es = "Escalar"

[nfr]
peak_rps = 2000
p95_ms = 100
availability = 0.999
budget_usd = 1000

[[request_types]]
id = "read"
share = 1.0
route = ["compute", "datastore"]

[[tests]]
id = "normal"
name = "Normal day"
name_es = "Un día normal"
duration_s = 10

[[tests]]
id = "spike"
name = "Spike"
name_es = "Pico"
hidden = true
duration_s = 10
traffic = { spike = { at = 2, x = 4, for = 5 } }

[pass]
error_rate = 0.001
"#;

const HINTS: &str =
    "## 1\n\nLook at the app tier.\n\n## 2\n\nMore instances.\n\n## 3\n\nFour of them.\n";

fn write_problem(root: &Path, id: &str, toml: &str) -> PathBuf {
    let dir = root.join("problems").join(id);
    std::fs::create_dir_all(&dir).unwrap();
    let r = registry();
    let files: [(&str, Vec<u8>); 9] = [
        ("problem.toml", toml.as_bytes().to_vec()),
        (
            "statement.md",
            b"# Demo\n\n## Goal\n\nServe reads.\n".to_vec(),
        ),
        (
            "statement.es.md",
            "# Demo\n\n## Objetivo\n\nServir lecturas.\n"
                .as_bytes()
                .to_vec(),
        ),
        ("hints.md", HINTS.as_bytes().to_vec()),
        ("hints.es.md", HINTS.as_bytes().to_vec()),
        (
            "editorial.md",
            b"# Editorial\n\n## Why\n\nBecause.\n".to_vec(),
        ),
        (
            "editorial.es.md",
            "# Editorial\n\n## Por qué\n\nPorque.\n".as_bytes().to_vec(),
        ),
        (
            "reference.kbarch",
            ka_app::kbarch::to_bytes(&design("ref", 4.0), &r).unwrap(),
        ),
        (
            "naive.kbarch",
            ka_app::kbarch::to_bytes(&design("naive", 1.0), &r).unwrap(),
        ),
    ];
    for (n, b) in files {
        std::fs::write(dir.join(n), b).unwrap();
    }
    dir
}

/// The shipped Guide (every build needs all 25 entries), without its links to the shipped
/// problems, which this temporary content root doesn't have.
fn copy_guide(root: &Path) {
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content/guide");
    for e in std::fs::read_dir(&src).unwrap() {
        let dir = e.unwrap().path();
        let out = root.join("guide").join(dir.file_name().unwrap());
        std::fs::create_dir_all(&out).unwrap();
        for f in ["entry.toml", "entry.md", "entry.es.md"] {
            let text = std::fs::read_to_string(dir.join(f)).unwrap();
            let text = if f == "entry.toml" {
                text.lines()
                    .filter(|l| !l.starts_with("seen_in = "))
                    .map(|l| {
                        if l.starts_with("practice = ") {
                            "practice = []"
                        } else {
                            l
                        }
                    })
                    .collect::<Vec<_>>()
                    .join("\n")
            } else {
                text
            };
            std::fs::write(out.join(f), text).unwrap();
        }
    }
}

#[test]
fn a_valid_problem_loads_validates_and_builds() {
    let root = temp("valid");
    write_problem(&root, "demo", TOML);
    copy_guide(&root);
    let r = registry();
    let problems = load_problems(&root, &r).unwrap();
    assert_eq!(problems.len(), 1);
    assert_eq!(problems[0].hints_en.len(), 3);
    assert_eq!(validate_problems(&problems, &r), vec![]);
    // 1.1: the app's content needs a reviewer's questions for every problem.
    let missing = build_content(&root, &r).err().unwrap();
    assert_eq!(missing.len(), 1);
    assert!(
        missing[0].to_string().contains("demo/review.toml"),
        "{missing:?}"
    );
    std::fs::write(root.join("problems/demo/review.toml"), ASKS).unwrap();
    let data = build_content(&root, &r).unwrap();
    assert_eq!(data.problems.len(), 1);
    let row = &data.problems[0];
    assert_eq!(row.difficulty, "easy");
    assert!(row.ref_cost > 0.0);
    assert!(row.ref_p95_ms > 0.0);
    // N1: the reference and naive designs' points, as a docs row (no schema change).
    let pts = data
        .docs
        .iter()
        .find(|d| d.kind == "points" && d.id == row.id)
        .expect("points row");
    let pts: ka_core::problem::ProblemPoints = serde_json::from_str(&pts.json).unwrap();
    assert_eq!(pts.reference.cost_usd, row.ref_cost);
    assert_eq!(pts.reference.p95_ms, row.ref_p95_ms);
    assert!(pts.naive.cost_usd > 0.0 && pts.naive.p99_ms >= pts.naive.p95_ms);
    // 1.0: the obvious first design, for the picture beside the problem list.
    let first = data
        .docs
        .iter()
        .find(|d| d.kind == "first" && d.id == row.id)
        .expect("first row");
    let first = ka_app::kbarch::parse(first.json.as_bytes(), &r).unwrap();
    assert_eq!(first, problems[0].naive);
    assert!(
        data.meta
            .iter()
            .any(|(k, v)| k == "content_hash" && v.len() == 64)
    );
    let out = root.join("out").join("content.db");
    write_db(&out, &data).unwrap();
    let db = tokio::runtime::Builder::new_current_thread()
        .enable_time()
        .build()
        .unwrap()
        .block_on(async {
            let db = ka_store::ContentDb::open(&out).await.unwrap();
            let p = db.problem("demo").await.unwrap().unwrap();
            db.close().await;
            p
        });
    assert_eq!(&db, row);
}

const ASKS: &str = r#"
[[question]]
id = "same-code"
en = { ask = "Two people save at once. Who wins?", name = "At once", line = "Both press Save.", answer = "SECRET one. The second try fails." }
es = { ask = "Dos personas guardan a la vez. ¿Quién gana?", name = "A la vez", line = "Las dos pulsan Guardar.", answer = "Uno. Dos." }
pt = { ask = "Duas pessoas salvam ao mesmo tempo. Quem ganha?", name = "Juntas", line = "As duas salvam.", answer = "Um. Dois." }
label = [{ kind = "sql", tone = "good", en = "refuses", es = "rechaza", pt = "recusa" }]
[[question]]
id = "deleted"
en = { ask = "Someone deletes it. Who still sees it?", name = "Deleted", line = "It is gone.", answer = "One. Two." }
es = { ask = "Alguien lo borra. ¿Quién lo ve todavía?", name = "Borrado", line = "Ya no está.", answer = "Uno. Dos." }
pt = { ask = "Alguém apaga. Quem ainda vê?", name = "Apagado", line = "Sumiu.", answer = "Um. Dois." }
label = [{ kind = "app", tone = "note", en = "asks", es = "pregunta", pt = "pergunta" }]
"#;

/// 1.1: a problem's questions load, are checked, and reach `content.db` as `asks` rows.
#[test]
fn a_problems_questions_are_checked_and_built() {
    let root = temp("asks");
    let dir = write_problem(&root, "demo", TOML);
    let r = registry();
    let check = || validate_problems(&load_problems(&root, &r).unwrap(), &r);
    // None yet: no issue, and the list names it.
    assert_eq!(check(), vec![]);
    let p = load_problems(&root, &r).unwrap();
    assert_eq!(ka_pack::problems::without_asks(&p), ["demo"]);
    std::fs::write(dir.join("review.toml"), ASKS).unwrap();
    assert_eq!(check(), vec![]);
    let p = load_problems(&root, &r).unwrap();
    assert!(ka_pack::problems::without_asks(&p).is_empty());
    let doc = p[0].asks_doc("demo").unwrap().unwrap();
    assert_eq!((doc.kind.as_str(), doc.id.as_str()), ("asks", "demo"));
    let back: ka_core::asks::AskFile = serde_json::from_str(&doc.json).unwrap();
    assert_eq!(Some(&back), p[0].asks.as_ref());
    // A label at a part the reference lacks, and an unfinished text.
    std::fs::write(dir.join("review.toml"), ASKS.replace("\"sql\"", "\"mqtt\"")).unwrap();
    assert!(
        check()[0].to_string().contains("no \"mqtt\""),
        "{:?}",
        check()
    );
    let todo = ASKS.replace("SECRET one.", &format!("{}.", ka_pack::TODO_MARKER));
    std::fs::write(dir.join("review.toml"), todo).unwrap();
    assert!(check().iter().any(|i| i.to_string().contains("unfinished")));
    // Two problems never ask the same, whatever the capitals and commas.
    std::fs::write(dir.join("review.toml"), ASKS).unwrap();
    let other = write_problem(
        &root,
        "other",
        &TOML
            .replace("\"demo\"", "\"other\"")
            .replace("number = 1", "number = 2"),
    );
    std::fs::write(
        other.join("review.toml"),
        ASKS.replace("Two people save at once.", "Two people SAVE, at once!"),
    )
    .unwrap();
    assert!(
        check()
            .iter()
            .any(|i| i.to_string().contains("asks the same"))
    );
    // Strict: an unknown field is refused.
    std::fs::write(other.join("review.toml"), format!("extra = 1\n{ASKS}")).unwrap();
    assert!(load_problems(&root, &r).is_err());
}

#[test]
fn the_content_hash_changes_with_any_file() {
    let root = temp("hash");
    write_problem(&root, "demo", TOML);
    let a = ka_pack::content_hash(&root).unwrap();
    assert_eq!(a, ka_pack::content_hash(&root).unwrap());
    std::fs::write(
        root.join("problems/demo/hints.es.md"),
        HINTS.replace("Four", "Cuatro"),
    )
    .unwrap();
    assert_ne!(a, ka_pack::content_hash(&root).unwrap());
}

#[test]
fn structural_problems_are_reported_with_their_file() {
    let root = temp("broken");
    let bad = TOML
        .replace("id = \"demo\"", "id = \"other\"")
        .replace("share = 1.0", "share = 0.5")
        .replace("hidden = true\n", "")
        .replace(
            "route = [\"compute\", \"datastore\"]",
            "route = [\"compute\", \"external:mail\"]",
        )
        .replace(
            "traffic = { spike = { at = 2, x = 4, for = 5 } }",
            "chaos = [{ partition = { zone = \"us-east\", at = 2 } }, { split = { zone = \"@primary\", at = 3 } }]",
        )
        .replace("error_rate = 0.001", "error_rate = 0.5");
    write_problem(&root, "demo", &bad);
    std::fs::write(root.join("problems/demo/editorial.es.md"), "# Editorial\n").unwrap();
    let r = registry();
    let problems = load_problems(&root, &r).unwrap();
    let issues = validate_problems(&problems, &r);
    let text: Vec<String> = issues.iter().map(|i| i.to_string()).collect();
    let has = |s: &str| text.iter().any(|t| t.contains(s));
    assert!(has("differs from the folder"), "{text:#?}");
    assert!(has("add up to 0.5"), "{text:#?}");
    assert!(has("needs at least one hidden test"), "{text:#?}");
    assert!(has("external \"mail\""), "{text:#?}");
    assert!(has("editorial.es.md: 0 sections"), "{text:#?}");
    assert!(has("zone \"us-east\" is neither"), "{text:#?}");
    assert!(!has("zone \"@primary\""), "{text:#?}");
    assert!(has("test normal: an error limit above 10%"), "{text:#?}");
    assert!(build_content(&root, &r).is_err());
}

#[test]
fn a_missing_file_or_bad_hints_fail_loading() {
    let root = temp("missing");
    let dir = write_problem(&root, "demo", TOML);
    std::fs::remove_file(dir.join("naive.kbarch")).unwrap();
    std::fs::write(dir.join("hints.es.md"), "## 1\n\nUna.\n\n## 2\n\nDos.\n").unwrap();
    let issues = load_problems(&root, &registry()).unwrap_err();
    let text: Vec<String> = issues.iter().map(|i| i.to_string()).collect();
    assert!(
        text.iter().any(|t| t.contains("naive.kbarch: missing")),
        "{text:#?}"
    );
}

#[test]
fn a_scaffolded_problem_is_refused_until_its_todos_are_filled() {
    let root = temp("scaffold");
    let dir = scaffold::new_problem(&root, "my-problem").unwrap();
    assert!(dir.join("hints.es.md").exists());
    assert!(
        scaffold::new_problem(&root, "my-problem").is_err(),
        "exists"
    );
    assert!(scaffold::new_problem(&root, "Bad Id").is_err());
    let r = registry();
    let problems = load_problems(&root, &r).unwrap();
    let issues = validate_problems(&problems, &r);
    assert!(
        issues.iter().any(|i| i.message.contains("TODO(ka-pack)")),
        "{issues:#?}"
    );
}

#[test]
fn hints_need_three_tiers() {
    assert_eq!(parse_hints(HINTS).unwrap().len(), 3);
    assert!(parse_hints("## 1\na\n## 3\nc\n## 2\nb\n").is_err());
    assert!(parse_hints("intro\n## 1\na\n## 2\nb\n## 3\nc\n").is_err());
    assert!(parse_hints("## 1\na\n## 2\n\n## 3\nc\n").is_err());
}

#[test]
fn run_checks_judge_the_reference_and_the_naive_design() {
    let root = temp("run");
    write_problem(&root, "demo", TOML);
    let r = registry();
    let problems = load_problems(&root, &r).unwrap();
    // The reference (4 app instances) passes; the naive one (1 instance) fails the hidden
    // spike.
    let (issues, reference, naive) = ka_pack::run::check_problem(&problems[0], &r);
    assert!(issues.is_empty(), "{issues:#?}");
    assert_eq!(reference.verdict, ka_judge::Verdict::Accepted);
    assert_ne!(naive.verdict, ka_judge::Verdict::Accepted);

    // A naive design that passes everything is refused.
    let same = std::fs::read(root.join("problems/demo/reference.kbarch")).unwrap();
    std::fs::write(root.join("problems/demo/naive.kbarch"), same).unwrap();
    let problems = load_problems(&root, &r).unwrap();
    let issues = ka_pack::run::run_checks(&problems, &r, false);
    assert!(
        issues
            .iter()
            .any(|i| i.message.contains("must fail at least one hidden test")),
        "{issues:#?}"
    );
}

#[test]
fn s7_problems_only_loads_the_named_folders_and_ignores_a_broken_draft_elsewhere() {
    let root = temp("only");
    write_problem(&root, "demo", TOML);
    let draft = write_problem(
        &root,
        "draft",
        &TOML.replace("id = \"demo\"", "id = \"draft\""),
    );
    std::fs::remove_file(draft.join("naive.kbarch")).unwrap();
    assert!(
        load_problems(&root, &registry()).is_err(),
        "the draft breaks a full load"
    );
    let only = ["demo".to_string()];
    let p = ka_pack::problems::load_problems_only(&root, &registry(), Some(&only)).unwrap();
    assert_eq!(p.len(), 1);
    assert_eq!(p[0].def.id, "demo");
}

/// ADR 0026: the shipped briefs, twists, game days and story have every Portuguese twin.
#[test]
fn t_the_shipped_content_has_every_portuguese_twin() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content");
    let missing =
        ka_pack::coverage::pt_missing(&root, &ka_core::registry()).expect("content loads");
    assert!(missing.is_empty(), "missing pt-BR: {missing:#?}");
}
