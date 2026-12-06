//! A9 service tests: AI off by default, the config rules, the key, no request the user didn't
//! start, redaction, the cache, follow-ups, cancel, hidden tests and the fake provider. Every
//! server is a std TcpListener on 127.0.0.1: nothing resolves a name or leaves this computer.

use super::*;
use crate::AppPaths;
use crate::problems::judge_design;
use crate::problems::tests::{app as demo_app, design};
use crate::testutil::temp_dir;
use ka_review::MemoryKeyStore;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::atomic::{AtomicUsize, Ordering};

const KEY: &str = "sk-ant-TESTKEY-redaction-0123456789";

/// A scripted server: one reply per connection, in order; after the script, 500s. It counts
/// every connection and keeps every request (line, headers and body) it received.
struct Stub {
    base: String,
    hits: Arc<AtomicUsize>,
    seen: Arc<Mutex<Vec<String>>>,
}

fn stub(replies: Vec<(u16, String, u64)>) -> Stub {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://127.0.0.1:{}", listener.local_addr().unwrap().port());
    let hits = Arc::new(AtomicUsize::new(0));
    let seen = Arc::new(Mutex::new(Vec::new()));
    let (h, s) = (hits.clone(), seen.clone());
    std::thread::spawn(move || {
        let mut script = replies.into_iter();
        for stream in listener.incoming() {
            let Ok(stream) = stream else { return };
            h.fetch_add(1, Ordering::SeqCst);
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut req = String::new();
            let mut len = 0usize;
            loop {
                let mut line = String::new();
                if reader.read_line(&mut line).unwrap_or(0) == 0 {
                    break;
                }
                if let Some(v) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                    len = v.trim().parse().unwrap_or(0);
                }
                req.push_str(&line);
                if line == "\r\n" {
                    break;
                }
            }
            let mut body = vec![0u8; len];
            let _ = reader.read_exact(&mut body);
            req.push_str(&String::from_utf8_lossy(&body));
            s.lock().unwrap().push(req);
            let (status, text, delay) = script.next().unwrap_or((500, "{}".into(), 0));
            std::thread::sleep(Duration::from_millis(delay));
            let mut out = stream;
            let _ = write!(
                out,
                "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}",
                text.len()
            );
        }
    });
    Stub { base, hits, seen }
}

/// An OpenAI-style chat completion carrying `content`.
fn chat(content: &str) -> String {
    json!({
        "choices": [{"message": {"role": "assistant", "content": content}}],
        "usage": {"prompt_tokens": 1200, "completion_tokens": 300}
    })
    .to_string()
}

fn review_json(node: &str) -> String {
    let s = |n: u8| json!({"score": n, "why": "Because."});
    json!({
        "summary": "A small design that works on a normal day.",
        "strengths": ["Short path."],
        "issues": [{
            "title": "One database", "detail": "If it stops, everything stops.",
            "severity": "high", "category": "reliability", "nodes": [node], "guide": null
        }],
        "rubric": {"scalability": s(3), "reliability": s(2), "cost": s(4), "simplicity": s(5)},
        "tradeoffs": [],
        "followups": ["What if the database dies?", "Ten times the traffic?", "Where is the bottleneck?"]
    })
    .to_string()
}

fn followup_json() -> String {
    json!({"answer": "Add a replica.", "nodes": ["db"], "guide": null}).to_string()
}

fn req(feature: &str, submission_id: Option<i64>) -> AiRequest {
    AiRequest {
        feature: feature.into(),
        problem_id: Some("demo".into()),
        design: design(),
        submission_id,
        sandbox_run: None,
        lang: "en".into(),
    }
}

fn config(provider: Option<&str>, base: Option<String>) -> AiConfigInput {
    AiConfigInput {
        provider: provider.map(Into::into),
        model: "m1".into(),
        base_url: base,
        connect_timeout_s: 5,
        total_timeout_s: 10,
        preview_skip: false,
    }
}

async fn app_with_keys() -> App {
    let mut app = demo_app().await;
    app.set_key_store(Arc::new(MemoryKeyStore::new()));
    app
}

/// Points the app at a stub as an OpenAI-compatible server, with the test key stored.
async fn use_stub(app: &App, s: &Stub) {
    app.set_ai_config(config(
        Some("openai-compat"),
        Some(format!("{}/v1", s.base)),
    ))
    .await
    .unwrap();
    app.set_ai_key(KEY.into()).await.unwrap();
}

fn code(r: Result<impl std::fmt::Debug>) -> AppErrorCode {
    r.unwrap_err().code
}

#[tokio::test]
async fn ai_is_off_by_default_and_asks_nothing() {
    let app = app_with_keys().await;
    let c = app.ai_config().await.unwrap();
    assert_eq!(c.provider, None);
    assert!(!c.has_key && !c.preview_skip && c.fake.is_none());
    assert_eq!(c.models[0].id, "claude-sonnet-5-5");
    assert_eq!(c.models[0].input_usd, Some(2.0));
    assert_eq!(
        code(app.ai_run(req("review", None), 1, false).await),
        AppErrorCode::AiNotConfigured
    );
    assert_eq!(
        code(app.ai_preview(req("review", None)).await),
        AppErrorCode::AiNotConfigured
    );
    assert_eq!(
        code(app.test_ai_connection().await),
        AppErrorCode::AiNotConfigured
    );
    assert_eq!(
        code(app.set_ai_key(KEY.into()).await),
        AppErrorCode::AiNotConfigured
    );
    // Without a key store from the shell, nothing can be stored.
    let bare = demo_app().await;
    assert!(!bare.ai_config().await.unwrap().keychain_available);
}

#[tokio::test]
async fn the_config_is_checked() {
    let app = app_with_keys().await;
    let bad = |p: Option<&str>, u: Option<&str>| config(p, u.map(Into::into));
    assert_eq!(
        code(app.set_ai_config(bad(Some("evil"), None)).await),
        AppErrorCode::InvalidInput
    );
    assert_eq!(
        code(
            app.set_ai_config(bad(Some("openai-compat"), Some("http://example.com/v1")))
                .await
        ),
        AppErrorCode::AiUrlNotAllowed
    );
    assert_eq!(
        code(app.set_ai_config(bad(Some("openai-compat"), None)).await),
        AppErrorCode::AiUrlNotAllowed
    );
    assert_eq!(
        code(
            app.set_ai_config(bad(
                Some("openai-compat"),
                Some("https://u:p@example.com/v1")
            ))
            .await
        ),
        AppErrorCode::AiUrlNotAllowed
    );
    let mut c = bad(Some("anthropic"), None);
    c.total_timeout_s = 1;
    assert_eq!(code(app.set_ai_config(c).await), AppErrorCode::InvalidInput);
    let mut c = bad(Some("anthropic"), None);
    c.model = " ".into();
    assert_eq!(code(app.set_ai_config(c).await), AppErrorCode::InvalidInput);
    let ok = app
        .set_ai_config(bad(
            Some("openai-compat"),
            Some("http://localhost:11434/v1"),
        ))
        .await
        .unwrap();
    assert_eq!(ok.base_url.as_deref(), Some("http://localhost:11434/v1"));
    // Anthropic ignores a URL: it always uses its own API.
    let a = app
        .set_ai_config(bad(Some("anthropic"), Some("https://x.example/v1")))
        .await
        .unwrap();
    assert_eq!(a.base_url, None);
}

#[tokio::test]
async fn keys_follow_the_provider_and_never_come_back() {
    let app = app_with_keys().await;
    app.set_ai_config(config(Some("anthropic"), None))
        .await
        .unwrap();
    assert_eq!(
        code(app.set_ai_key("short".into()).await),
        AppErrorCode::AiKeychain
    );
    let c = app.set_ai_key(format!("  {KEY}\n")).await.unwrap();
    assert!(c.has_key);
    assert!(!serde_json::to_string(&c).unwrap().contains("TESTKEY"));
    // Another provider has its own entry.
    let o = app
        .set_ai_config(config(
            Some("openai-compat"),
            Some("http://localhost:1234/v1".into()),
        ))
        .await
        .unwrap();
    assert!(!o.has_key);
    let a = app
        .set_ai_config(config(Some("anthropic"), None))
        .await
        .unwrap();
    assert!(a.has_key);
    assert!(!app.remove_ai_key().await.unwrap().has_key);
    // Clearing history leaves the key alone.
    app.set_ai_key(KEY.into()).await.unwrap();
    app.clear_ai_history().await.unwrap();
    assert!(app.ai_config().await.unwrap().has_key);
}

/// Only `ai_run`, `ai_followup` and `test_ai_connection` connect. Opening the app, the config,
/// the preview, usage, the latest answer and threads make no connection at all.
#[tokio::test]
async fn nothing_connects_unless_the_user_sends() {
    let s = stub(vec![]);
    let mut app = app_with_keys().await;
    use_stub(&app, &s).await;
    let user_db = app.data_dir.join("user.db");
    app.ai_config().await.unwrap();
    app.set_ai_config(config(
        Some("openai-compat"),
        Some(format!("{}/v1", s.base)),
    ))
    .await
    .unwrap();
    let p = app.ai_preview(req("review", None)).await.unwrap();
    assert!(!p.cached && p.body.contains("\"model\":\"m1\""));
    app.ai_preview(req("explain", None)).await.unwrap();
    app.ai_usage().await.unwrap();
    app.ai_latest("review".into(), Some("demo".into()), design())
        .await
        .unwrap();
    app.ai_thread(1, 0).await.unwrap();
    app.reset_ai_previews().await.unwrap();
    app.close().await;
    // A fresh start with AI configured: still nothing.
    app = App::open(AppPaths {
        user_db,
        dev_data: true,
        content_db: None,
        packs_dir: None,
    })
    .await
    .unwrap();
    app.set_key_store(Arc::new(MemoryKeyStore::new()));
    app.ai_config().await.unwrap();
    assert_eq!(s.hits.load(Ordering::SeqCst), 0);
    // Test connection is the user's own request.
    let _ = app.test_ai_connection().await;
    assert_eq!(s.hits.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn a_review_is_sent_cached_reviewed_again_and_followed_up() {
    let s = stub(vec![
        (200, chat(&review_json("db")), 0),
        (200, chat(&review_json("app")), 0),
        (200, chat(&followup_json()), 0),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let first = app.ai_run(req("review", None), 1, false).await.unwrap();
    assert!(!first.cached);
    assert_eq!((first.input_tokens, first.output_tokens), (1200, 300));
    let AiOutput::Review(r) = &first.output else {
        panic!()
    };
    assert_eq!(r.issues[0].nodes, ["db"]);
    // The same inputs: the stored answer, no request.
    let again = app.ai_run(req("review", None), 2, false).await.unwrap();
    assert!(again.cached);
    assert_eq!(again.response_id, first.response_id);
    assert!(app.ai_preview(req("review", None)).await.unwrap().cached);
    assert_eq!(s.hits.load(Ordering::SeqCst), 1);
    // Reopening Results finds it by design.
    let latest = app
        .ai_latest("review".into(), Some("demo".into()), design())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(latest.response_id, first.response_id);
    // "Review again" replaces it, keeping its id.
    let forced = app.ai_run(req("review", None), 3, true).await.unwrap();
    assert!(!forced.cached);
    assert_eq!(forced.response_id, first.response_id);
    // A follow-up on question 0.
    let f = AiFollowupRequest {
        response_id: forced.response_id,
        question: 0,
        text: "Would a replica be enough?".into(),
        request: req("review", None),
    };
    let t = app.ai_followup(f.clone(), 4).await.unwrap();
    assert_eq!(
        (t.ai, t.text.as_str(), t.nodes.clone()),
        (true, "Add a replica.", vec!["db".to_string()])
    );
    let thread = app.ai_thread(forced.response_id, 0).await.unwrap();
    assert_eq!(thread.len(), 2);
    assert_eq!(thread[0].text, "Would a replica be enough?");
    assert_eq!(thread[1].text, "Add a replica.");
    // The follow-up named its question and carried the review.
    let sent = s.seen.lock().unwrap().last().cloned().unwrap();
    assert!(sent.contains("What if the database dies?"), "{sent}");
    // A changed design can't be followed up.
    let mut moved = f.clone();
    moved.request.design.nodes.pop();
    moved.request.design.edges.pop();
    assert_eq!(
        code(app.ai_followup(moved, 5).await),
        AppErrorCode::InvalidInput
    );
    let mut bad = f.clone();
    bad.question = 3;
    assert_eq!(
        code(app.ai_followup(bad, 6).await),
        AppErrorCode::InvalidInput
    );
    // Usage counts every sent request: two reviews and a follow-up.
    let u = app.ai_usage().await.unwrap();
    assert_eq!((u[0].requests, u[0].input_tokens), (3, 3600));
    assert_eq!(u[0].cost_usd, None);
}

#[tokio::test]
async fn a_thread_holds_three_exchanges() {
    let mut replies = vec![(200, chat(&review_json("db")), 0)];
    replies.extend((0..3).map(|_| (200, chat(&followup_json()), 0)));
    let s = stub(replies);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let r = app.ai_run(req("review", None), 1, false).await.unwrap();
    let f = |n: u32| AiFollowupRequest {
        response_id: r.response_id,
        question: 1,
        text: format!("Question {n}"),
        request: req("review", None),
    };
    for n in 0..3 {
        app.ai_followup(f(n), 10 + n).await.unwrap();
    }
    assert_eq!(
        code(app.ai_followup(f(3), 20).await),
        AppErrorCode::InvalidInput
    );
    assert_eq!(s.hits.load(Ordering::SeqCst), 4);
    let empty = AiFollowupRequest {
        text: "  ".into(),
        ..f(0)
    };
    assert_eq!(
        code(app.ai_followup(empty, 21).await),
        AppErrorCode::InvalidInput
    );
}

#[tokio::test]
async fn provider_errors_have_stable_codes() {
    let s = stub(vec![
        (401, "{}".into(), 0),
        (429, "{}".into(), 0),
        (503, "{}".into(), 0),
        (404, "{}".into(), 0),
        (200, chat("not json"), 0),
        (200, chat("still not json"), 0),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let want = [
        AppErrorCode::AiBadKey,
        AppErrorCode::AiRateLimited,
        AppErrorCode::AiServer,
        AppErrorCode::AiBadRequest,
        AppErrorCode::AiInvalidOutput,
    ];
    for (i, w) in want.into_iter().enumerate() {
        let e = app
            .ai_run(req("review", None), i as u32, true)
            .await
            .unwrap_err();
        assert_eq!(e.code, w, "{e:?}");
    }
    // Nothing was stored or counted for a failed request.
    assert!(app.ai_usage().await.unwrap().is_empty());
    assert!(
        app.ai_latest("review".into(), Some("demo".into()), design())
            .await
            .unwrap()
            .is_none()
    );
    // A closed port on this computer is "not running", not a timeout.
    let port = {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        l.local_addr().unwrap().port()
    };
    app.set_ai_config(config(
        Some("openai-compat"),
        Some(format!("http://127.0.0.1:{port}/v1")),
    ))
    .await
    .unwrap();
    app.set_ai_key(KEY.into()).await.unwrap();
    assert_eq!(
        code(app.ai_run(req("review", None), 9, true).await),
        AppErrorCode::AiUnreachableLocal
    );
}

#[tokio::test]
async fn cancel_stops_a_request() {
    let s = stub(vec![(200, chat(&review_json("db")), 3000)]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let started = std::time::Instant::now();
    let (r, ()) = tokio::join!(app.ai_run(req("review", None), 7, false), async {
        tokio::time::sleep(Duration::from_millis(200)).await;
        app.ai_cancel(7);
    });
    assert_eq!(r.unwrap_err().code, AppErrorCode::AiCancelled);
    assert!(started.elapsed() < Duration::from_millis(2500));
    // The id is free again.
    assert!(app.ai.inflight.lock().unwrap().is_empty());
}

/// D10: the run comes from the stored submission, and a hidden test keeps only its name and
/// verdict.
#[tokio::test]
async fn a_submission_run_hides_hidden_test_numbers() {
    let app = app_with_keys().await;
    let s = stub(vec![]);
    use_stub(&app, &s).await;
    let (def, ref_cost) = app.problem_for_judging("demo").await.unwrap();
    let j = judge_design(&def, &design(), app.registry(), ref_cost);
    let sub = app
        .record_submission(&design(), j, "2026-12-06")
        .await
        .unwrap();
    let p = app
        .ai_preview(req("review", Some(sub.submission_id)))
        .await
        .unwrap();
    let body: Value = serde_json::from_str(&p.body).unwrap();
    let text = body.to_string();
    assert!(text.contains("Database dies"));
    assert!(text.contains("Normal day"));
    // Find the run block and check the hidden test in it.
    let user = body["messages"]
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["role"] == "user")
        .unwrap();
    let content = user["content"].as_str().unwrap();
    let run = content
        .split("<<<DATA name=\"run\"")
        .nth(1)
        .and_then(|r| r.split_once(">>>\n"))
        .map(|(_, r)| r.split("\n<<<END DATA").next().unwrap())
        .unwrap();
    let run: Value = serde_json::from_str(run).unwrap();
    let hidden = run["tests"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["hidden"] == true)
        .unwrap();
    assert!(hidden.get("metrics").is_none(), "{hidden}");
    let shown = run["tests"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["hidden"] == false)
        .unwrap();
    assert!(shown["metrics"]["p95_ms"].is_number());
    // Never the hidden test's chaos, positions, the design name or id.
    assert!(
        !content.contains("add_ms")
            && !content.contains("\"position\"")
            && !content.contains("\"viewport\"")
    );
    // Another problem's submission is refused.
    let mut other = req("review", Some(sub.submission_id));
    other.problem_id = None;
    assert_eq!(
        code(app.ai_preview(other).await),
        AppErrorCode::InvalidInput
    );
    assert_eq!(s.hits.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn sandbox_numbers_are_checked_and_trimmed() {
    let app = app_with_keys().await;
    let s = stub(vec![]);
    use_stub(&app, &s).await;
    let mut r = req("explain", None);
    r.problem_id = None;
    r.sandbox_run = Some(SandboxRunSummary {
        p95_ms: 40.0,
        p99_ms: 90.0,
        error_rate: 0.01,
        throughput_rps: 500.0,
        cost_month: 300.0,
        busiest: vec![
            NodeLoad {
                node: "db".into(),
                utilisation: 0.9,
            },
            NodeLoad {
                node: "C:\\Users\\someone".into(),
                utilisation: 0.5,
            },
        ],
        bottlenecks: vec!["db".into(), "nope".into()],
    });
    let p = app.ai_preview(r.clone()).await.unwrap();
    assert!(p.body.contains("p95_ms") && !p.body.contains("someone") && !p.body.contains("nope"));
    let mut bad = r.clone();
    bad.sandbox_run.as_mut().unwrap().error_rate = f64::NAN;
    assert_eq!(code(app.ai_preview(bad).await), AppErrorCode::InvalidInput);
    let mut lang = r;
    lang.lang = "xx".into();
    assert_eq!(code(app.ai_preview(lang).await), AppErrorCode::InvalidInput);
}

fn explain_json(estimated: bool) -> String {
    json!({
        "overview": "Requests reach the app, which reads the database.",
        "walkthroughs": [{"request_type": "read", "steps": [
            {"text": "The app takes the request.", "nodes": ["app"]},
            {"text": "It reads the row.", "nodes": ["db"]}
        ]}],
        "peak": {"text": "The database fills first.", "estimated": estimated},
        "look_at": [{"text": "One database.", "nodes": ["db"]}]
    })
    .to_string()
}

/// A9.3: "at peak" is marked an estimate exactly when no run went with the request, whatever the
/// model says.
#[tokio::test]
async fn explain_marks_peak_estimated_by_the_run_not_the_model() {
    let s = stub(vec![
        (200, chat(&explain_json(false)), 0),
        (200, chat(&explain_json(true)), 0),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let mut no_run = req("explain", None);
    no_run.problem_id = None;
    let a = app.ai_run(no_run.clone(), 1, false).await.unwrap();
    let AiOutput::Explain(e) = &a.output else {
        panic!()
    };
    assert!(e.peak.estimated);
    assert_eq!(e.walkthroughs[0].steps[1].nodes, ["db"]);
    // Stored as the app set it.
    let latest = app
        .ai_latest("explain".into(), None, design())
        .await
        .unwrap()
        .unwrap();
    let AiOutput::Explain(e) = &latest.output else {
        panic!()
    };
    assert!(e.peak.estimated);
    let mut with_run = no_run;
    with_run.sandbox_run = Some(SandboxRunSummary {
        p95_ms: 40.0,
        p99_ms: 90.0,
        error_rate: 0.0,
        throughput_rps: 500.0,
        cost_month: 300.0,
        busiest: vec![],
        bottlenecks: vec![],
    });
    let b = app.ai_run(with_run, 2, false).await.unwrap();
    let AiOutput::Explain(e) = &b.output else {
        panic!()
    };
    assert!(!e.peak.estimated);
}

/// Plan §9.4: the key appears nowhere but the request header: not in user.db (WAL included), an
/// export, an error, any answer to the UI, or a panic message.
#[tokio::test]
async fn the_key_never_leaves_the_keychain() {
    let s = stub(vec![
        (200, chat(&review_json("db")), 0),
        (200, chat(&followup_json()), 0),
        (401, "{}".into(), 0),
        (500, format!("{{\"error\":\"bad key {KEY}\"}}"), 0),
        (200, chat("not json"), 0),
        (200, chat("not json"), 0),
    ]);
    let app = app_with_keys().await;
    use_stub(&app, &s).await;
    let mut ipc: Vec<String> = Vec::new();
    let mut push = |v: String| ipc.push(v);
    push(serde_json::to_string(&app.ai_config().await.unwrap()).unwrap());
    push(serde_json::to_string(&app.ai_preview(req("review", None)).await.unwrap()).unwrap());
    let r = app.ai_run(req("review", None), 1, false).await.unwrap();
    push(serde_json::to_string(&r).unwrap());
    let f = AiFollowupRequest {
        response_id: r.response_id,
        question: 0,
        text: "Why?".into(),
        request: req("review", None),
    };
    push(serde_json::to_string(&app.ai_followup(f, 2).await.unwrap()).unwrap());
    push(serde_json::to_string(&app.ai_thread(r.response_id, 0).await.unwrap()).unwrap());
    for i in 0..3 {
        let e = app
            .ai_run(req("review", None), 10 + i, true)
            .await
            .unwrap_err();
        push(serde_json::to_string(&e).unwrap());
        push(format!("{e} {e:?}"));
    }
    push(serde_json::to_string(&app.ai_usage().await.unwrap()).unwrap());
    // The key did go out, in the header only.
    let sent = s.seen.lock().unwrap().clone();
    assert!(
        sent.iter()
            .all(|r| r.contains(&format!("authorization: Bearer {KEY}"))
                || r.to_ascii_lowercase().contains(&format!(
                    "authorization: bearer {}",
                    KEY.to_ascii_lowercase()
                )))
    );
    assert!(
        sent.iter()
            .all(|r| r.split("\r\n\r\n").nth(1).is_some_and(|b| !b.contains(KEY)))
    );
    // An export.
    let export = serde_json::to_string(&app.user.export_all(|_| true).await.unwrap()).unwrap();
    push(export);
    // Every ReviewError, through the app's mapping.
    for e in [
        ReviewError::BadKey,
        ReviewError::NoKey,
        ReviewError::Keychain(KeychainFailure::Failed),
        ReviewError::InvalidOutput { reason: "x".into() },
    ] {
        let a = ai_error(e.clone());
        push(format!("{e} {e:?} {a} {a:?}"));
    }
    // A panic with the key in scope.
    let secret = Secret::new(KEY).unwrap();
    let caught = std::panic::catch_unwind(|| panic!("request failed: {secret:?}"));
    let msg = caught
        .unwrap_err()
        .downcast::<String>()
        .map(|b| *b)
        .unwrap_or_default();
    assert!(msg.contains("Secret(***)"));
    push(msg);
    for v in &ipc {
        assert!(!v.contains("TESTKEY"), "{v}");
    }
    // Every byte of user.db and its WAL.
    for f in ["user.db", "user.db-wal"] {
        if let Ok(bytes) = std::fs::read(app.data_dir.join(f)) {
            assert!(!bytes.windows(7).any(|w| w == b"TESTKEY"), "{f}");
        }
    }
}

#[tokio::test]
async fn anthropic_requests_carry_the_key_header_and_version() {
    let s = stub(vec![(
        200,
        json!({
            "content": [{"type": "text", "text": review_json("db")}],
            "usage": {"input_tokens": 1000, "output_tokens": 200}
        })
        .to_string(),
        0,
    )]);
    let mut app = app_with_keys().await;
    app.set_anthropic_base(&s.base);
    let mut c = config(Some("anthropic"), None);
    c.model = "claude-haiku-5-5".into();
    app.set_ai_config(c).await.unwrap();
    assert_eq!(
        code(app.ai_run(req("review", None), 1, false).await),
        AppErrorCode::AiNoKey
    );
    app.set_ai_key(KEY.into()).await.unwrap();
    let p = app.ai_preview(req("review", None)).await.unwrap();
    assert!(p.endpoint.ends_with("/v1/messages"));
    assert!(p.est_cost_usd.is_some_and(|c| c > 0.0));
    let r = app.ai_run(req("review", None), 1, false).await.unwrap();
    assert!(
        r.cost_usd
            .is_some_and(|c| (c - (1000.0 * 0.10 + 200.0 * 0.50) / 1e6).abs() < 1e-12)
    );
    let sent = s.seen.lock().unwrap()[0].to_ascii_lowercase();
    assert!(sent.starts_with("post /v1/messages "));
    assert!(sent.contains(&format!("x-api-key: {}", KEY.to_ascii_lowercase())));
    assert!(sent.contains("anthropic-version: 2023-06-01"));
}

#[cfg(debug_assertions)]
#[tokio::test]
async fn the_fake_provider_is_a_dev_data_tool() {
    let app = app_with_keys().await;
    let c = app.set_ai_fake(Some("ok".into())).await.unwrap();
    assert_eq!(c.fake.as_deref(), Some("ok"));
    assert_eq!(c.fake_scenarios.len(), 7);
    let r = app.ai_run(req("review", None), 1, false).await.unwrap();
    let AiOutput::Review(out) = r.output else {
        panic!()
    };
    let ids = ["client", "app", "db"];
    assert!(
        out.issues
            .iter()
            .flat_map(|i| &i.nodes)
            .all(|n| ids.contains(&n.as_str()))
    );
    let e = app.ai_run(req("explain", None), 2, false).await.unwrap();
    assert!(matches!(e.output, AiOutput::Explain(_)));
    app.set_ai_fake(Some("bad_key".into())).await.unwrap();
    assert_eq!(
        code(app.ai_run(req("review", None), 3, true).await),
        AppErrorCode::AiBadKey
    );
    assert_eq!(
        code(app.set_ai_fake(Some("nope".into())).await),
        AppErrorCode::InvalidInput
    );
    assert!(app.set_ai_fake(None).await.unwrap().fake.is_none());
    // Without dev data there's no fake.
    let dir = temp_dir("ai-release-like");
    let plain = App::open(AppPaths {
        user_db: dir.join("user.db"),
        dev_data: false,
        content_db: None,
        packs_dir: None,
    })
    .await
    .unwrap();
    assert_eq!(
        code(plain.set_ai_fake(Some("ok".into())).await),
        AppErrorCode::DevOnly
    );
    assert!(plain.ai_config().await.unwrap().fake_scenarios.is_empty());
}

/// A release build has no fake provider, even with dev data.
#[cfg(not(debug_assertions))]
#[tokio::test]
async fn release_builds_refuse_the_fake_provider() {
    let app = app_with_keys().await;
    assert_eq!(
        code(app.set_ai_fake(Some("ok".into())).await),
        AppErrorCode::DevOnly
    );
    assert!(app.ai_config().await.unwrap().fake_scenarios.is_empty());
}

#[path = "ai_interview_tests.rs"]
mod interview_tests;
