//! Both providers against scripted HTTP stubs on 127.0.0.1 (std TcpListener, no mock crate).
//! No test resolves a name or leaves this computer. Each test checks what the stub received as
//! well as what the provider made of the answer.

use ka_review::anthropic::Anthropic;
use ka_review::contract::Ctx;
use ka_review::openai::OpenAiCompat;
use ka_review::provider::{Feature, Msg, Provider, ProviderConfig, ProviderKind, Request, Role};
use ka_review::run::{cancel_pair, complete_validated};
use ka_review::{ReviewError, Secret};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

const KEY: &str = "sk-ant-TESTKEY-stub-0123456789";

#[derive(Clone)]
struct Reply {
    status: u16,
    headers: Vec<(&'static str, String)>,
    body: String,
    delay: Duration,
}

fn reply(status: u16, body: &str) -> Reply {
    Reply {
        status,
        headers: vec![],
        body: body.to_string(),
        delay: Duration::ZERO,
    }
}

/// What the stub received: request line, lower-cased headers, body.
#[derive(Clone, Debug, Default)]
struct Seen {
    line: String,
    headers: Vec<(String, String)>,
    body: String,
}

impl Seen {
    fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.as_str())
    }
}

struct Stub {
    base: String,
    seen: Arc<Mutex<Vec<Seen>>>,
}

/// Serves the replies in order, one per connection (each reply says Connection: close).
fn stub(replies: Vec<Reply>) -> Stub {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://127.0.0.1:{}", listener.local_addr().unwrap().port());
    let seen = Arc::new(Mutex::new(Vec::new()));
    let log = seen.clone();
    thread::spawn(move || {
        for r in replies {
            let Ok((stream, _)) = listener.accept() else {
                return;
            };
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut s = Seen::default();
            reader.read_line(&mut s.line).unwrap();
            s.line = s.line.trim().to_string();
            let mut len = 0usize;
            loop {
                let mut h = String::new();
                reader.read_line(&mut h).unwrap();
                let h = h.trim();
                if h.is_empty() {
                    break;
                }
                let (k, v) = h.split_once(':').unwrap();
                let (k, v) = (k.trim().to_ascii_lowercase(), v.trim().to_string());
                if k == "content-length" {
                    len = v.parse().unwrap();
                }
                s.headers.push((k, v));
            }
            let mut body = vec![0u8; len];
            reader.read_exact(&mut body).unwrap();
            s.body = String::from_utf8(body).unwrap();
            log.lock().unwrap().push(s);
            thread::sleep(r.delay);
            let mut out = format!(
                "HTTP/1.1 {} X\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n",
                r.status,
                r.body.len()
            );
            for (k, v) in &r.headers {
                out.push_str(&format!("{k}: {v}\r\n"));
            }
            out.push_str("\r\n");
            out.push_str(&r.body);
            let mut stream = stream;
            let _ = stream.write_all(out.as_bytes());
            let _ = stream.flush();
        }
    });
    Stub { base, seen }
}

fn cfg(kind: ProviderKind, total: Duration) -> ProviderConfig {
    ProviderConfig {
        kind,
        model: "claude-sonnet-5-5".into(),
        base_url: None,
        connect_timeout: Duration::from_secs(2),
        total_timeout: total,
    }
}

fn anthropic(base: &str) -> Anthropic {
    Anthropic::new(
        &cfg(ProviderKind::Anthropic, Duration::from_secs(5)),
        Secret::new(KEY).unwrap(),
        base,
    )
    .unwrap()
}

fn openai(base: &str, key: Option<&str>) -> OpenAiCompat {
    let c = ProviderConfig {
        model: "llama3".into(),
        ..cfg(ProviderKind::OpenAiCompat, Duration::from_secs(5))
    };
    OpenAiCompat::new(
        &c,
        key.map(|k| Secret::new(k).unwrap()),
        &format!("{base}/v1"),
    )
    .unwrap()
}

fn followup_request() -> Request {
    Request {
        feature: Feature::Followup,
        system: "You are an interviewer.".into(),
        messages: vec![Msg {
            role: Role::User,
            text: "Why one DB?".into(),
        }],
        max_tokens: 800,
    }
}

fn ctx() -> Ctx {
    Ctx {
        nodes: ["db".to_string()].into_iter().collect(),
        ..Ctx::default()
    }
}

const GOOD: &str = r#"{"answer":"Because it is cheap.","nodes":["db"],"guide":null}"#;

fn messages_body(text: &str) -> String {
    serde_json::json!({ "content": [{ "type": "text", "text": text }], "usage": { "input_tokens": 120, "output_tokens": 30 } }).to_string()
}

fn chat_body(text: &str) -> String {
    serde_json::json!({ "choices": [{ "message": { "role": "assistant", "content": text } }], "usage": { "prompt_tokens": 90, "completion_tokens": 20 } }).to_string()
}

async fn run(p: &dyn Provider) -> Result<ka_review::run::Outcome, ReviewError> {
    let (_tx, rx) = cancel_pair();
    complete_validated(p, &followup_request(), &ctx(), rx).await
}

#[tokio::test]
async fn anthropic_success_sends_the_documented_request() {
    let s = stub(vec![reply(200, &messages_body(GOOD))]);
    let out = run(&anthropic(&s.base)).await.unwrap();
    assert!(!out.repaired);
    assert_eq!((out.usage.input_tokens, out.usage.output_tokens), (120, 30));
    let seen = s.seen.lock().unwrap()[0].clone();
    assert_eq!(seen.line, "POST /v1/messages HTTP/1.1");
    assert_eq!(seen.header("x-api-key"), Some(KEY));
    assert_eq!(seen.header("anthropic-version"), Some("2023-06-01"));
    let body: serde_json::Value = serde_json::from_str(&seen.body).unwrap();
    assert_eq!(body["model"], "claude-sonnet-5-5");
    assert_eq!(body["max_tokens"], 800);
    assert_eq!(body["system"], "You are an interviewer.");
    assert_eq!(body["messages"][0]["role"], "user");
    assert!(body.get("stream").is_none());
    // The preview's bytes are the wire bytes.
    assert_eq!(seen.body, anthropic(&s.base).encode(&followup_request()));
}

#[tokio::test]
async fn statuses_become_typed_errors() {
    for (status, headers, want) in [
        (401, vec![], ReviewError::BadKey),
        (403, vec![], ReviewError::BadKey),
        (
            429,
            vec![("retry-after", "7".to_string())],
            ReviewError::RateLimited {
                retry_after_s: Some(7),
            },
        ),
        (
            429,
            vec![],
            ReviewError::RateLimited {
                retry_after_s: None,
            },
        ),
        (500, vec![], ReviewError::Server { status: 500 }),
        (503, vec![], ReviewError::Server { status: 503 }),
        (404, vec![], ReviewError::BadRequest { status: 404 }),
    ] {
        let body =
            r#"{"type":"error","error":{"type":"x","message":"your key sk-ant-TESTKEY was bad"}}"#;
        let s = stub(vec![Reply {
            status,
            headers,
            body: body.into(),
            delay: Duration::ZERO,
        }]);
        let e = run(&anthropic(&s.base)).await.unwrap_err();
        assert_eq!(e, want, "{status}");
        // The response body (which here echoes part of a key) never reaches the error.
        assert!(!format!("{e} {e:?}").contains("TESTKEY"));
    }
}

#[tokio::test]
async fn a_slow_server_times_out() {
    let s = stub(vec![Reply {
        delay: Duration::from_secs(3),
        ..reply(200, &messages_body(GOOD))
    }]);
    let p = Anthropic::new(
        &cfg(ProviderKind::Anthropic, Duration::from_millis(600)),
        Secret::new(KEY).unwrap(),
        &s.base,
    )
    .unwrap();
    let t = Instant::now();
    assert_eq!(run(&p).await.unwrap_err(), ReviewError::Timeout);
    assert!(t.elapsed() < Duration::from_secs(2));
}

#[tokio::test]
async fn a_closed_port_is_unreachable_and_local() {
    let port = {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        l.local_addr().unwrap().port()
    };
    let p = openai(&format!("http://127.0.0.1:{port}"), None);
    assert_eq!(
        run(&p).await.unwrap_err(),
        ReviewError::Unreachable { local: true }
    );
    assert_eq!(
        ReviewError::Unreachable { local: true }.code(),
        "ai_unreachable_local"
    );
}

#[tokio::test]
async fn malformed_json_gets_one_repair_turn() {
    let s = stub(vec![
        reply(200, &messages_body("Sure, it's fine!")),
        reply(200, &messages_body(GOOD)),
    ]);
    let out = run(&anthropic(&s.base)).await.unwrap();
    assert!(out.repaired);
    assert_eq!(out.usage.input_tokens, 240);
    let seen = s.seen.lock().unwrap();
    assert_eq!(seen.len(), 2);
    let repair: serde_json::Value = serde_json::from_str(&seen[1].body).unwrap();
    let msgs = repair["messages"].as_array().unwrap();
    assert_eq!(msgs.len(), 3);
    assert_eq!(msgs[1]["role"], "assistant");
    assert!(
        msgs[2]["content"]
            .as_str()
            .unwrap()
            .contains("did not pass validation")
    );
}

#[tokio::test]
async fn a_bad_node_id_is_repaired_too_and_a_second_failure_is_invalid_output() {
    let bad = r#"{"answer":"x","nodes":["ghost"]}"#;
    let s = stub(vec![
        reply(200, &messages_body(bad)),
        reply(200, &messages_body("still not json")),
    ]);
    let e = run(&anthropic(&s.base)).await.unwrap_err();
    assert_eq!(e.code(), "ai_invalid_output");
    let first_repair = &s.seen.lock().unwrap()[1].body;
    assert!(first_repair.contains("\\\"ghost\\\" is not a node id"));
}

#[tokio::test]
async fn openai_json_mode_falls_back_to_plain_text() {
    let s = stub(vec![
        reply(
            400,
            r#"{"error":{"message":"response_format is not supported"}}"#,
        ),
        reply(200, &chat_body(GOOD)),
    ]);
    let out = run(&openai(&s.base, None)).await.unwrap();
    assert_eq!(out.usage.input_tokens, 90);
    let seen = s.seen.lock().unwrap();
    assert_eq!(seen[0].line, "POST /v1/chat/completions HTTP/1.1");
    let first: serde_json::Value = serde_json::from_str(&seen[0].body).unwrap();
    let second: serde_json::Value = serde_json::from_str(&seen[1].body).unwrap();
    assert_eq!(first["response_format"]["type"], "json_object");
    assert!(second.get("response_format").is_none());
    assert_eq!(first["messages"][0]["role"], "system");
    // Ollama-style: no key, no Authorization header.
    assert!(seen[0].header("authorization").is_none());
}

#[tokio::test]
async fn openai_sends_a_bearer_key_when_one_is_set() {
    let s = stub(vec![reply(200, &chat_body(GOOD))]);
    run(&openai(&s.base, Some("sk-openai-0123456789")))
        .await
        .unwrap();
    assert_eq!(
        s.seen.lock().unwrap()[0].header("authorization"),
        Some("Bearer sk-openai-0123456789")
    );
}

#[tokio::test]
async fn cancel_stops_a_request_in_flight() {
    let s = stub(vec![Reply {
        delay: Duration::from_secs(5),
        ..reply(200, &messages_body(GOOD))
    }]);
    let p = anthropic(&s.base);
    let (tx, rx) = cancel_pair();
    let req = followup_request();
    let c = ctx();
    let t = Instant::now();
    let task = complete_validated(&p, &req, &c, rx);
    let cancel = async {
        tokio::time::sleep(Duration::from_millis(150)).await;
        tx.send(true).unwrap();
    };
    let (r, _) = tokio::join!(task, cancel);
    assert_eq!(r.unwrap_err(), ReviewError::Cancelled);
    assert!(t.elapsed() < Duration::from_secs(2));
}

#[tokio::test]
async fn test_connection_lists_models_without_spending_tokens() {
    let s = stub(vec![reply(
        200,
        r#"{"data":[{"id":"claude-sonnet-5-5"},{"id":"claude-haiku-5-5"}]}"#,
    )]);
    let ids = anthropic(&s.base).test_connection().await.unwrap();
    assert_eq!(ids, ["claude-sonnet-5-5", "claude-haiku-5-5"]);
    let seen = s.seen.lock().unwrap()[0].clone();
    assert_eq!(seen.line, "GET /v1/models HTTP/1.1");
    assert_eq!(seen.header("x-api-key"), Some(KEY));

    let s = stub(vec![reply(
        200,
        r#"{"object":"list","data":[{"id":"llama3"},{"id":"qwen2"}]}"#,
    )]);
    assert_eq!(
        openai(&s.base, None).test_connection().await.unwrap(),
        ["llama3", "qwen2"]
    );
    assert_eq!(s.seen.lock().unwrap()[0].line, "GET /v1/models HTTP/1.1");

    let s = stub(vec![reply(401, "{}")]);
    assert_eq!(
        anthropic(&s.base).test_connection().await.unwrap_err(),
        ReviewError::BadKey
    );
}

#[tokio::test]
async fn redirects_are_not_followed() {
    let s = stub(vec![Reply {
        headers: vec![("location", "http://127.0.0.1:9/steal".into())],
        ..reply(307, "")
    }]);
    assert_eq!(
        run(&anthropic(&s.base)).await.unwrap_err(),
        ReviewError::BadRequest { status: 307 }
    );
    assert_eq!(s.seen.lock().unwrap().len(), 1);
}

#[test]
fn http_is_refused_for_remote_hosts() {
    let c = cfg(ProviderKind::OpenAiCompat, Duration::from_secs(5));
    assert!(matches!(
        OpenAiCompat::new(&c, None, "http://example.com/v1"),
        Err(ReviewError::UrlNotAllowed)
    ));
    assert!(matches!(
        Anthropic::new(&c, Secret::new(KEY).unwrap(), "http://api.anthropic.com"),
        Err(ReviewError::UrlNotAllowed)
    ));
}
