use super::*;
use crate::problems::judge_design;
use crate::problems::tests::{demo_row, design};
use crate::testutil::temp_dir;
use crate::{AppPaths, RunRequest};
use ka_core::PropValue;
use ka_store::ReviewAnswer as A;

const SECRET: &str = "SECRET";

fn questions() -> AskFile {
    let q = |id: &str, kind: &str| {
        let words = |lang: &str| {
            serde_json::json!({"ask": format!("{lang} {id}?"), "name": id, "line": "A line.",
                "answer": format!("{SECRET} {lang}. And more.")})
        };
        serde_json::json!({"id": id, "en": words("en"), "es": words("es"), "pt": words("pt"),
            "label": [{"kind": kind, "tone": "good", "en": SECRET, "es": SECRET, "pt": SECRET}]})
    };
    serde_json::from_value(serde_json::json!({
        "question": [q("same-code", "sql"), q("deleted", "cache")]
    }))
    .unwrap()
}

/// Frames nobody looks at.
struct Drop;
impl crate::live::FrameSink for Drop {
    fn send(&mut self, _: Vec<u8>) -> bool {
        true
    }
}

async fn app(name: &str) -> App {
    let dir = temp_dir(name);
    let content = dir.join("content.db");
    ka_store::write_content(
        &content,
        &ka_store::ContentData {
            problems: vec![demo_row(None)],
            docs: vec![
                ka_store::DocRow {
                    kind: "asks".into(),
                    id: "demo".into(),
                    json: serde_json::to_string(&questions()).unwrap(),
                },
                ka_store::DocRow {
                    kind: "strict".into(),
                    id: "demo".into(),
                    json: "{}".into(),
                },
            ],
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

async fn solve(app: &App) {
    let (def, cost) = app.problem_for_judging("demo").await.unwrap();
    let j = judge_design(&def, &design(), app.registry(), cost);
    app.record_submission(&design(), j, "2026-12-27")
        .await
        .unwrap();
    assert!(app.is_solved("demo").await.unwrap());
}

async fn ask(app: &App, measure: bool) -> AskList {
    app.asks(design(), "demo", measure, || false)
        .await
        .unwrap()
        .expect("questions")
}

fn keys(l: &AskList) -> Vec<&str> {
    l.items.iter().map(|i| i.key.as_str()).collect()
}

/// The spoiler test: whatever the UI receives before the solve holds no answer, no label and no
/// number, and no replay shows the loss either.
#[tokio::test]
async fn before_the_solve_there_are_questions_and_nothing_else() {
    let app = app("asks-before").await;
    for measure in [false, true] {
        let l = ask(&app, measure).await;
        let sent = serde_json::to_string(&l).unwrap();
        assert!(!sent.contains(SECRET), "{sent}");
        for number in ["failed", "p95", "undone", "busier"] {
            assert!(!sent.contains(number), "{number} in {sent}");
        }
        assert!(!l.solved);
        assert_eq!(l.items.len(), if measure { 4 } else { 3 });
    }
    let replay = |part: Option<&str>| RunRequest {
        preset: crate::sandbox::SandboxPreset::Normal,
        problem: None,
        lesson: None,
        loss: Some(LossReplay {
            problem_id: "demo".into(),
            part: part.map(str::to_owned),
        }),
        speed: 1.0,
        chaos: vec![],
        start_s: 0.0,
        duration_s: None,
    };
    let e = app
        .start_run(&design(), replay(Some("db")), Drop)
        .await
        .unwrap_err();
    assert_eq!(e.code, AppErrorCode::ReviewLocked);
    // The calm day is no secret.
    app.start_run(&design(), replay(None), Drop).await.unwrap();
    let e = app
        .answer_ask(&design(), "demo", "off:db", Some(A::Risk))
        .await
        .unwrap_err();
    assert_eq!(e.code, AppErrorCode::ReviewLocked);
    // Solved: the replay is the measured run, and it doesn't count as a run of the problem.
    solve(&app).await;
    let info = app
        .start_run(&design(), replay(Some("db")), Drop)
        .await
        .unwrap();
    assert_eq!(info.chaos.len(), 1);
    let copy = app
        .start_run(&design(), replay(Some("app")), Drop)
        .await
        .unwrap();
    assert!(copy.chaos.is_empty(), "one copy of four has no marker");
    assert_eq!(app.problem_brief("demo").await.unwrap().runs, 0);
}

#[tokio::test]
async fn solved_the_numbers_the_answers_and_the_order() {
    let app = app("asks-solved").await;
    solve(&app).await;
    let l = ask(&app, true).await;
    assert!(l.solved && l.measured);
    // Two about the design, then one of the problem's.
    assert_eq!(keys(&l), [FRONT, "off:db", "ask:same-code", "ask:deleted"]);
    let AskAbout::SwitchedOff { part, loss } = &l.items[1].about else {
        panic!("{l:?}")
    };
    let loss = loss.as_ref().unwrap();
    assert_eq!((part.as_str(), loss.copies), ("db", 1));
    assert!(loss.failed > 0.5 && !loss.survives);
    let AskAbout::Problem { pt, marks, .. } = &l.items[2].about else {
        panic!("{l:?}")
    };
    assert!(pt.answer.as_ref().unwrap().starts_with("SECRET pt"));
    assert_eq!(marks[0].part, "db");
    // The design has no cache: its label is left out, the question stays.
    let AskAbout::Problem { marks, en, .. } = &l.items[3].about else {
        panic!("{l:?}")
    };
    assert!(marks.is_empty() && en.answer.is_some());
    // At once, without measuring: the same without the measured ones.
    assert_eq!(
        keys(&ask(&app, false).await),
        [FRONT, "ask:same-code", "ask:deleted"]
    );
    // The same design, the same answer; and nothing was written.
    assert_eq!(ask(&app, true).await, l);
}

#[tokio::test]
async fn answers_belong_to_a_design_and_can_change() {
    let app = app("asks-answers").await;
    solve(&app).await;
    let d = design();
    let put = async |d: &Design, key: &str, a| app.answer_ask(d, "demo", key, a).await;
    put(&d, "off:db", Some(A::Risk)).await.unwrap();
    put(&d, FRONT, Some(A::Forgot)).await.unwrap();
    put(&d, "ask:same-code", Some(A::Read)).await.unwrap();
    let said = async |d: Design| {
        let l = app.asks(d, "demo", true, || false).await.unwrap().unwrap();
        l.items
            .into_iter()
            .filter_map(|i| i.answer.map(|a| (i.key, a)))
            .collect::<Vec<_>>()
    };
    assert_eq!(said(d.clone()).await.len(), 3);
    // Moved and renamed: still that design.
    let mut moved = d.clone();
    moved.nodes[1].position.x += 80.0;
    moved.nodes[1].label = "Servers".into();
    moved.nodes.reverse();
    assert_eq!(said(moved).await.len(), 3);
    // Another number of servers: another design, whose questions are open again. What was read
    // about the problem stays read.
    let mut more = d.clone();
    more.nodes[1]
        .props
        .insert("instances".into(), PropValue::Number(6.0));
    assert_eq!(said(more).await, [("ask:same-code".to_owned(), A::Read)]);
    put(&d, "off:db", Some(A::Hosting)).await.unwrap();
    put(&d, FRONT, None).await.unwrap();
    assert_eq!(
        said(d.clone()).await,
        [
            ("off:db".to_owned(), A::Hosting),
            ("ask:same-code".to_owned(), A::Read)
        ]
    );
    // Only answers that fit, to questions that exist.
    for (key, a) in [
        ("off:nothing", A::Risk),
        ("ask:nothing", A::Read),
        ("whatever", A::Risk),
        ("off:db", A::Read),
        ("off:db", A::Forgot),
        ("ask:same-code", A::Hosting),
    ] {
        let e = put(&d, key, Some(a)).await.unwrap_err();
        assert_eq!(e.code, AppErrorCode::InvalidInput, "{key} {a:?}");
    }
}

#[tokio::test]
async fn nothing_changes_for_scores_and_attempts() {
    let app = app("asks-score").await;
    solve(&app).await;
    let before = (
        app.list_problems().await.unwrap(),
        app.submissions("demo").await.unwrap(),
        app.badges().await.unwrap(),
    );
    ask(&app, true).await;
    app.answer_ask(&design(), "demo", FRONT, Some(A::Hosting))
        .await
        .unwrap();
    let after = (
        app.list_problems().await.unwrap(),
        app.submissions("demo").await.unwrap(),
        app.badges().await.unwrap(),
    );
    assert_eq!(before, after);
}

#[tokio::test]
async fn it_stops_and_drills_are_never_asked_about() {
    let app = app("asks-stop").await;
    let stopped = app.asks(design(), "demo", true, || true).await.unwrap();
    assert_eq!(stopped, None);
    for id in ["flaw--single-primary", "outage--dns", "story--small"] {
        assert_eq!(app.asks(design(), id, true, || false).await.unwrap(), None);
    }
    let empty = Design::empty("e", "E");
    let l = app.asks(empty, "demo", true, || false).await.unwrap();
    // No design to ask about: the problem's own questions stay.
    assert!(l.is_none_or(|l| keys(&l) == ["ask:same-code", "ask:deleted"]));
}

/// Strict mode opens with the solve, tries every part, and keeps nothing but the pass: the
/// score, the submissions and the attempts stay as they were.
#[tokio::test]
async fn strict_mode_opens_once_solved_and_changes_no_score() {
    let app = app("strict").await;
    let e = app.strict_run(design(), "demo", || false).await;
    assert_eq!(e.unwrap_err().code, AppErrorCode::ReviewLocked);
    solve(&app).await;
    let before = app.list_problems().await.unwrap().remove(0);
    assert_eq!(before.strict, Some(StrictState::default()));
    // The demo's only database dies.
    let s = app
        .strict_run(design(), "demo", || false)
        .await
        .unwrap()
        .unwrap();
    assert!(s.tests_passed && !s.passed);
    assert!(s.losses.iter().any(|l| l.part == "db" && !l.survives));
    let after = app.list_problems().await.unwrap().remove(0);
    assert_eq!(
        after.strict,
        Some(StrictState {
            passed: false,
            attempts: 1
        })
    );
    assert_eq!(
        (after.best_score, after.best_cost, after.status),
        (before.best_score, before.best_cost, before.status)
    );
    assert_eq!(app.user.submissions("demo").await.unwrap().len(), 1);
    assert!(
        app.badges()
            .await
            .unwrap()
            .iter()
            .any(|b| b.id == "strict-1" && !b.earned)
    );
    // Stopped halfway: not a try.
    assert!(
        app.strict_run(design(), "demo", || true)
            .await
            .unwrap()
            .is_none()
    );
    app.user.record_strict("demo", true).await.unwrap();
    assert!(
        app.badges()
            .await
            .unwrap()
            .iter()
            .any(|b| b.id == "strict-1" && b.earned)
    );
    assert_eq!(app.user.strict_results().await.unwrap()[0].attempts, 2);
}
