//! The lesson recorder (L0): a recorded draft exports in the samples' own format and style,
//! and Verify measures callouts like `validate --run`.

use ka_core::lesson::LessonDraft;
use ka_core::registry;
use ka_core::story::{CalloutMetric, StepRun};
use ka_pack::recorder::{
    draft_to_sample, export_lesson, measure_step, sample_to_draft, sample_toml, verify_lesson,
};
use ka_pack::{load_problems, load_samples};

fn content() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content")
}

fn temp_content(tag: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("ka-recorder-{tag}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("samples")).unwrap();
    // Verify needs the problems next to the samples: link-free copy of the problem folders it uses.
    copy_dir(
        &content().join("problems/news-feed"),
        &dir.join("problems/news-feed"),
    );
    dir
}

fn copy_dir(from: &std::path::Path, to: &std::path::Path) {
    std::fs::create_dir_all(to).unwrap();
    for e in std::fs::read_dir(from).unwrap().flatten() {
        let p = e.path();
        if p.is_dir() {
            copy_dir(&p, &to.join(e.file_name()));
        } else {
            std::fs::copy(&p, to.join(e.file_name())).unwrap();
        }
    }
}

fn news_feed_draft() -> LessonDraft {
    let r = registry();
    let s = load_samples(&content(), &r)
        .unwrap()
        .into_iter()
        .find(|s| s.def.id == "news-feed-fan-out")
        .unwrap();
    sample_to_draft(&s.def, &s.snapshots)
}

#[test]
fn every_shipped_sample_writes_back_in_the_same_style() {
    // hello-traffic writes `start_s = 0` by hand, which reads the same as leaving it out.
    let r = registry();
    for s in load_samples(&content(), &r).unwrap() {
        let toml = sample_toml(&s.def);
        let back: ka_core::story::SampleDef = toml::from_str(&toml).unwrap();
        assert_eq!(back, s.def, "{}", s.def.id);
        if s.def.id != "hello-traffic" {
            assert_eq!(toml, s.toml.replace("\r\n", "\n"), "{}", s.def.id);
        }
    }
}

#[test]
fn re_recording_news_feed_gives_the_same_files() {
    let r = registry();
    let dir = temp_content("roundtrip");
    let out = export_lesson(&dir, &news_feed_draft(), &r).unwrap();
    assert_eq!(out.dir, "samples/news-feed-fan-out");
    assert_eq!(out.files.len(), 3);
    for name in ["sample.toml", "naive.kbarch", "reference.kbarch"] {
        let a = std::fs::read_to_string(content().join("samples/news-feed-fan-out").join(name))
            .unwrap()
            .replace("\r\n", "\n");
        let b = std::fs::read_to_string(dir.join("samples/news-feed-fan-out").join(name)).unwrap();
        assert_eq!(a, b, "{name}");
    }
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn export_removes_snapshots_no_step_uses_and_refuses_bad_drafts() {
    let r = registry();
    let dir = temp_content("stale");
    let folder = dir.join("samples/news-feed-fan-out");
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::write(folder.join("old.kbarch"), "{}").unwrap();
    std::fs::write(dir.join("samples/keep.kbarch"), "{}").unwrap();
    export_lesson(&dir, &news_feed_draft(), &r).unwrap();
    assert!(!folder.join("old.kbarch").exists());
    assert!(
        dir.join("samples/keep.kbarch").exists(),
        "only the sample's folder is touched"
    );

    let mut bad = news_feed_draft();
    bad.id = "../x".into();
    assert!(
        draft_to_sample(&bad, &r)
            .unwrap_err()
            .contains("valid lesson id")
    );
    let mut bad = news_feed_draft();
    bad.steps[2].snapshot = "naive.kbarch".into();
    assert!(
        draft_to_sample(&bad, &r)
            .unwrap_err()
            .contains("different design")
    );
    let mut bad = news_feed_draft();
    bad.steps[0].snapshot = "naive".into();
    assert!(
        draft_to_sample(&bad, &r)
            .unwrap_err()
            .contains("snapshot name")
    );
    let mut bad = news_feed_draft();
    bad.steps.clear();
    assert!(draft_to_sample(&bad, &r).is_err());
    // Panning between two recordings of one design is still one snapshot.
    let mut moved = news_feed_draft();
    moved.steps[1].design.viewport.x += 120.0;
    assert!(draft_to_sample(&moved, &r).is_ok());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn verify_reports_written_against_measured() {
    let r = registry();
    let dir = temp_content("verify");
    let mut draft = news_feed_draft();
    // A wrong number: step 2 claims 200 ms where the simulator gives ~349.
    draft.steps[1].callout.as_mut().unwrap().after = 200.0;
    export_lesson(&dir, &draft, &r).unwrap();
    let check = verify_lesson(&dir, "news-feed-fan-out", &r).unwrap();
    assert_eq!(check.callouts.len(), 5, "four afters and one before");
    let bad: Vec<_> = check.callouts.iter().filter(|c| !c.ok).collect();
    assert_eq!(bad.len(), 1);
    assert_eq!((bad[0].step, bad[0].which.as_str()), (2, "after"));
    assert!((bad[0].measured - 349.0).abs() < 349.0 * 0.15);
    assert_eq!(check.issues.len(), 1, "{:?}", check.issues);
    assert!(verify_lesson(&dir, "nope", &r).is_err());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn measure_matches_the_callout_check() {
    let r = registry();
    let problems = load_problems(&content(), &r).unwrap();
    let p = &problems
        .iter()
        .find(|p| p.def.id == "news-feed")
        .unwrap()
        .def;
    let d = news_feed_draft();
    let run = StepRun {
        test: Some("read-storm".into()),
        preset: None,
        start_s: 16.0,
        speed: 1.0,
    };
    let m = measure_step(&d.steps[0].design, &run, Some(p), &r).unwrap();
    assert!(ka_pack::recorder::callout_ok(
        CalloutMetric::P95Ms,
        349.0,
        m.get(CalloutMetric::P95Ms)
    ));
}

#[test]
fn sample_format_keeps_the_tour_mark() {
    let r = registry();
    let dir = temp_content("format");
    copy_dir(
        &content().join("samples/hello-traffic"),
        &dir.join("samples/hello-traffic"),
    );
    ka_pack::recorder::format_named(&dir, "samples", &["hello-traffic".into()], &r).unwrap();
    let toml = std::fs::read_to_string(dir.join("samples/hello-traffic/sample.toml")).unwrap();
    assert!(toml.contains("\ntour = true\n"), "{toml}");
    assert!(toml.contains("[[quiz]]"));
    let _ = std::fs::remove_dir_all(&dir);
}
