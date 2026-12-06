//! The Anthropic Messages API (plan §2.1): `POST /v1/messages` with `x-api-key` and
//! `anthropic-version`, and `GET /v1/models` to test a key without spending tokens.

use crate::error::ReviewError;
use crate::http;
use crate::keys::Secret;
use crate::provider::{BoxFuture, Provider, ProviderConfig, Request, Response, Role, Usage};
use serde::Deserialize;
use serde_json::json;

/// The API's base URL (the only one real requests use; tests pass a local stub).
pub const API_BASE: &str = "https://api.anthropic.com";
pub const API_VERSION: &str = "2023-06-01";

/// The default model: the one place it is named (plan §2.1).
pub const DEFAULT_MODEL: &str = "claude-sonnet-5-5";

/// The presets Settings offers: (model id, label key).
pub const PRESETS: [(&str, &str); 3] = [
    ("claude-sonnet-5-5", "balanced"),
    ("claude-haiku-5-5", "cheapest"),
    ("claude-opus-5-5", "deepest"),
];

pub struct Anthropic {
    client: reqwest::Client,
    base: String,
    model: String,
    key: Secret,
}

impl Anthropic {
    /// `base` is [`API_BASE`] in the app; tests pass `http://127.0.0.1:<port>`.
    pub fn new(cfg: &ProviderConfig, key: Secret, base: &str) -> Result<Self, ReviewError> {
        let base = http::check_base_url(base)?;
        Ok(Anthropic {
            client: http::client(cfg)?,
            base,
            model: cfg.model.clone(),
            key,
        })
    }

    fn local(&self) -> bool {
        http::is_local(&self.base)
    }

    fn headers(&self, rb: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        rb.header("x-api-key", self.key.expose())
            .header("anthropic-version", API_VERSION)
    }
}

#[derive(Deserialize)]
struct MessagesOut {
    #[serde(default)]
    content: Vec<Block>,
    #[serde(default)]
    usage: Option<UsageOut>,
}

#[derive(Deserialize)]
struct Block {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    text: String,
}

#[derive(Deserialize)]
struct UsageOut {
    #[serde(default)]
    input_tokens: u64,
    #[serde(default)]
    output_tokens: u64,
}

#[derive(Deserialize)]
struct ModelsOut {
    #[serde(default)]
    data: Vec<ModelOut>,
}

#[derive(Deserialize)]
struct ModelOut {
    id: String,
}

impl Provider for Anthropic {
    fn encode(&self, req: &Request) -> String {
        let messages: Vec<_> = req
            .messages
            .iter()
            .map(|m| json!({ "role": match m.role { Role::User => "user", Role::Assistant => "assistant" }, "content": m.text }))
            .collect();
        json!({ "model": self.model, "max_tokens": req.max_tokens, "system": req.system, "messages": messages }).to_string()
    }

    fn endpoint(&self) -> String {
        http::display_endpoint(&format!("{}/v1/messages", self.base))
    }

    fn complete<'a>(&'a self, req: &'a Request) -> BoxFuture<'a, Result<Response, ReviewError>> {
        Box::pin(async move {
            let local = self.local();
            let resp = self
                .headers(self.client.post(format!("{}/v1/messages", self.base)))
                .header("content-type", "application/json")
                .body(self.encode(req))
                .send()
                .await
                .map_err(|e| http::transport_error(&e, local))?;
            if !resp.status().is_success() {
                return Err(http::status_error(resp.status(), resp.headers()));
            }
            let body = http::read_body(resp, local).await?;
            let out: MessagesOut =
                serde_json::from_str(&body).map_err(|_| ReviewError::InvalidOutput {
                    reason: "the provider's answer was not a Messages response".into(),
                })?;
            let text: String = out
                .content
                .iter()
                .filter(|b| b.kind == "text")
                .map(|b| b.text.as_str())
                .collect();
            let usage = out
                .usage
                .map(|u| Usage {
                    input_tokens: u.input_tokens,
                    output_tokens: u.output_tokens,
                })
                .unwrap_or_default();
            Ok(Response { text, usage })
        })
    }

    fn test_connection(&self) -> BoxFuture<'_, Result<Vec<String>, ReviewError>> {
        Box::pin(async move {
            let local = self.local();
            let resp = self
                .headers(self.client.get(format!("{}/v1/models", self.base)))
                .send()
                .await
                .map_err(|e| http::transport_error(&e, local))?;
            if !resp.status().is_success() {
                return Err(http::status_error(resp.status(), resp.headers()));
            }
            let body = http::read_body(resp, local).await?;
            let out: ModelsOut =
                serde_json::from_str(&body).map_err(|_| ReviewError::InvalidOutput {
                    reason: "the model list was not readable".into(),
                })?;
            Ok(out.data.into_iter().map(|m| m.id).take(200).collect())
        })
    }
}
