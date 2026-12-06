//! The dev-only fake provider (plan §2.9, D7). It exists only in debug builds, and the app
//! offers it only with the dev data folder. It answers every feature from recorded fixtures,
//! with the design's real node ids put in, or fails in a chosen way. So a real-app pass can reach
//! every AI screen without a key or a network.

use crate::error::ReviewError;
use crate::provider::{BoxFuture, Feature, Provider, Request, Response, Role, Usage};
use serde_json::Value;
use std::time::Duration;

/// A marker that is in debug builds only; the release gate scans the release exe for it.
pub const FAKE_MARKER: &str = "KA_FAKE_PROVIDER_v1";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum FakeScenario {
    Ok,
    BadKey,
    RateLimited,
    Timeout,
    Unreachable,
    InvalidOutput,
    Server,
}

impl FakeScenario {
    pub const ALL: [FakeScenario; 7] = [
        FakeScenario::Ok,
        FakeScenario::BadKey,
        FakeScenario::RateLimited,
        FakeScenario::Timeout,
        FakeScenario::Unreachable,
        FakeScenario::InvalidOutput,
        FakeScenario::Server,
    ];

    pub fn id(self) -> &'static str {
        match self {
            FakeScenario::Ok => "ok",
            FakeScenario::BadKey => "bad_key",
            FakeScenario::RateLimited => "rate_limited",
            FakeScenario::Timeout => "timeout",
            FakeScenario::Unreachable => "unreachable",
            FakeScenario::InvalidOutput => "invalid_output",
            FakeScenario::Server => "server",
        }
    }

    pub fn parse(s: &str) -> Option<FakeScenario> {
        FakeScenario::ALL.into_iter().find(|f| f.id() == s)
    }
}

const REVIEW: &str = include_str!("../fixtures/review.ok.json");
const FOLLOWUP: &str = include_str!("../fixtures/followup.ok.json");
const EXPLAIN: &str = include_str!("../fixtures/explain.ok.json");
const INTERVIEW: &str = include_str!("../fixtures/interview_turn.ok.json");
const DEBRIEF: &str = include_str!("../fixtures/debrief.ok.json");

pub struct FakeProvider {
    scenario: FakeScenario,
    /// How long an answer takes, so loading states can be seen (0 in tests).
    delay: Duration,
}

impl FakeProvider {
    pub fn new(scenario: FakeScenario) -> Self {
        FakeProvider {
            scenario,
            delay: Duration::from_millis(1200),
        }
    }

    pub fn instant(scenario: FakeScenario) -> Self {
        FakeProvider {
            scenario,
            delay: Duration::ZERO,
        }
    }
}

/// The node ids and kinds in the request's design block (full design, or a diff's nodes).
fn design_nodes(req: &Request) -> Vec<(String, String)> {
    let Some(text) = req
        .messages
        .iter()
        .rev()
        .find(|m| m.role == Role::User)
        .map(|m| m.text.as_str())
    else {
        return vec![];
    };
    for name in ["design", "design_diff"] {
        let open = format!("<<<DATA name=\"{name}\" source=\"user\">>>\n");
        let close = format!("\n<<<END DATA name=\"{name}\">>>");
        let Some(a) = text.find(&open) else { continue };
        let body = &text[a + open.len()..];
        let Some(b) = body.find(&close) else { continue };
        let Ok(v) = serde_json::from_str::<Value>(&body[..b]) else {
            continue;
        };
        let mut out = Vec::new();
        for key in ["nodes", "added_nodes", "changed_nodes"] {
            for n in v.get(key).and_then(Value::as_array).into_iter().flatten() {
                if let (Some(id), Some(kind)) = (
                    n.get("id").and_then(Value::as_str),
                    n.get("kind").and_then(Value::as_str),
                ) {
                    out.push((id.to_string(), kind.to_string()));
                }
            }
        }
        return out;
    }
    vec![]
}

/// Swaps the fixture's "$0".."$9" node placeholders and "$kind0" for the design's own. With no
/// nodes, placeholders are dropped, guide links become null and practise links go.
fn fill(v: &mut Value, nodes: &[(String, String)]) {
    if nodes.is_empty() && v.get("kind").and_then(Value::as_str) == Some("$kind0") {
        *v = Value::Null;
        return;
    }
    match v {
        Value::Object(map) => map.values_mut().for_each(|val| fill(val, nodes)),
        Value::Array(items) => {
            items.iter_mut().for_each(|i| fill(i, nodes));
            items.retain(|i| {
                !i.as_str().is_some_and(|s| s.starts_with('$'))
                    && !i.get("target").is_some_and(Value::is_null)
            });
        }
        Value::String(s) if s == "$kind0" => {
            if let Some((_, k)) = nodes.first() {
                *s = k.clone();
            }
        }
        Value::String(s) => {
            if let Some(id) = node_for(s, nodes) {
                *s = id;
            }
        }
        _ => {}
    }
}

fn node_for(placeholder: &str, nodes: &[(String, String)]) -> Option<String> {
    let n: usize = placeholder.strip_prefix('$')?.parse().ok()?;
    if nodes.is_empty() {
        None
    } else {
        Some(nodes[n % nodes.len()].0.clone())
    }
}

fn answer(req: &Request) -> String {
    let nodes = design_nodes(req);
    let mut v: Value = match req.feature {
        Feature::Review => serde_json::from_str(REVIEW),
        Feature::Followup => serde_json::from_str(FOLLOWUP),
        Feature::Explain => serde_json::from_str(EXPLAIN),
        Feature::Debrief => serde_json::from_str(DEBRIEF),
        Feature::InterviewTurn => {
            // A scripted interview: the next line for the phase the request names.
            let script: Value = serde_json::from_str(INTERVIEW).unwrap_or(Value::Null);
            let asked = req
                .messages
                .iter()
                .filter(|m| m.role == Role::Assistant)
                .count();
            let lines = script
                .get("turns")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            Ok(lines
                .get(asked.min(lines.len().saturating_sub(1)))
                .cloned()
                .unwrap_or(Value::Null))
        }
    }
    .unwrap_or(Value::Null);
    if let Value::Object(map) = &mut v {
        map.remove("_marker");
    }
    fill(&mut v, &nodes);
    v.to_string()
}

impl Provider for FakeProvider {
    fn encode(&self, req: &Request) -> String {
        serde_json::json!({ "fake": self.scenario.id(), "max_tokens": req.max_tokens, "system": req.system, "messages": req.messages }).to_string()
    }

    fn endpoint(&self) -> String {
        "fake://dev".into()
    }

    fn complete<'a>(&'a self, req: &'a Request) -> BoxFuture<'a, Result<Response, ReviewError>> {
        Box::pin(async move {
            tokio::time::sleep(self.delay).await;
            let usage = Usage {
                input_tokens: crate::payload::estimate_tokens(&self.encode(req)),
                output_tokens: 300,
            };
            match self.scenario {
                FakeScenario::Ok => Ok(Response {
                    text: answer(req),
                    usage,
                }),
                FakeScenario::InvalidOutput => Ok(Response {
                    text: "Sure! Here is my review: it looks great.".into(),
                    usage,
                }),
                FakeScenario::BadKey => Err(ReviewError::BadKey),
                FakeScenario::RateLimited => Err(ReviewError::RateLimited {
                    retry_after_s: Some(30),
                }),
                FakeScenario::Timeout => Err(ReviewError::Timeout),
                FakeScenario::Unreachable => Err(ReviewError::Unreachable { local: true }),
                FakeScenario::Server => Err(ReviewError::Server { status: 503 }),
            }
        })
    }

    fn test_connection(&self) -> BoxFuture<'_, Result<Vec<String>, ReviewError>> {
        Box::pin(async move {
            match self.scenario {
                FakeScenario::BadKey => Err(ReviewError::BadKey),
                FakeScenario::Unreachable => Err(ReviewError::Unreachable { local: true }),
                _ => Ok(vec!["fake-small".into(), "fake-large".into()]),
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::{AiOutput, Ctx};
    use crate::payload;
    use crate::run::{cancel_pair, complete_validated};

    fn ctx_for(d: &payload::DesignView) -> Ctx {
        Ctx {
            nodes: d.nodes.iter().map(|n| n.id.clone()).collect(),
            guide: d.nodes.iter().map(|n| (n.kind.clone(), 2u16)).collect(),
            ..Ctx::default()
        }
    }

    #[tokio::test]
    async fn every_feature_answers_validly_with_real_ids() {
        let fake = FakeProvider::instant(FakeScenario::Ok);
        for f in Feature::ALL {
            let mut input = payload::tests::input(f);
            if f == Feature::Followup {
                input.review = Some("{}".into());
                input.thread = vec![payload::Turn {
                    ai: false,
                    text: "Why?".into(),
                }];
            }
            let p = payload::build(&input);
            let ctx = ctx_for(&input.design);
            let (_tx, rx) = cancel_pair();
            let out = complete_validated(&fake, &p.request, &ctx, rx)
                .await
                .unwrap_or_else(|e| panic!("{f:?}: {e}"));
            assert_eq!(out.output.feature(), f);
            assert!(!out.repaired, "{f:?}");
            if let AiOutput::Review(r) = &out.output {
                assert!(
                    r.issues
                        .iter()
                        .all(|i| i.nodes.iter().all(|n| ctx.nodes.contains(n)))
                );
            }
        }
    }

    #[tokio::test]
    async fn error_scenarios_fail_the_right_way() {
        let p = payload::build(&payload::tests::input(Feature::Review));
        let ctx = ctx_for(&payload::tests::design());
        for (s, want) in [
            (FakeScenario::BadKey, "ai_bad_key"),
            (FakeScenario::RateLimited, "ai_rate_limited"),
            (FakeScenario::Timeout, "ai_timeout"),
            (FakeScenario::Unreachable, "ai_unreachable_local"),
            (FakeScenario::InvalidOutput, "ai_invalid_output"),
            (FakeScenario::Server, "ai_server"),
        ] {
            let (_tx, rx) = cancel_pair();
            let e = complete_validated(&FakeProvider::instant(s), &p.request, &ctx, rx)
                .await
                .unwrap_err();
            assert_eq!(e.code(), want);
        }
    }

    #[test]
    fn scenario_ids_round_trip() {
        for s in FakeScenario::ALL {
            assert_eq!(FakeScenario::parse(s.id()), Some(s));
        }
    }
}
