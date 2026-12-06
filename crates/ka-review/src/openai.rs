//! One OpenAI-compatible provider for Ollama, LM Studio, OpenAI and any custom base URL
//! (plan §2.1): `POST {base}/chat/completions`, `GET {base}/models`. The key is optional. It asks
//! for `response_format: json_object` and retries once without it when the server refuses that.

use crate::error::ReviewError;
use crate::http;
use crate::keys::Secret;
use crate::provider::{BoxFuture, Provider, ProviderConfig, Request, Response, Role, Usage};
use serde::Deserialize;
use serde_json::json;

/// Base URL presets: (id, URL). "custom" has no URL.
pub const PRESETS: [(&str, &str); 3] = [
    ("ollama", "http://localhost:11434/v1"),
    ("lm-studio", "http://localhost:1234/v1"),
    ("openai", "https://api.openai.com/v1"),
];

pub struct OpenAiCompat {
    client: reqwest::Client,
    base: String,
    model: String,
    key: Option<Secret>,
}

impl OpenAiCompat {
    pub fn new(cfg: &ProviderConfig, key: Option<Secret>, base: &str) -> Result<Self, ReviewError> {
        let base = http::check_base_url(base)?;
        Ok(OpenAiCompat {
            client: http::client(cfg)?,
            base,
            model: cfg.model.clone(),
            key,
        })
    }

    fn local(&self) -> bool {
        http::is_local(&self.base)
    }

    fn auth(&self, rb: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        match &self.key {
            Some(k) => rb.header("authorization", format!("Bearer {}", k.expose())),
            None => rb,
        }
    }

    fn body(&self, req: &Request, json_mode: bool) -> String {
        let mut messages = vec![json!({ "role": "system", "content": req.system })];
        messages.extend(
            req.messages
                .iter()
                .map(|m| json!({ "role": match m.role { Role::User => "user", Role::Assistant => "assistant" }, "content": m.text })),
        );
        let mut body =
            json!({ "model": self.model, "max_tokens": req.max_tokens, "messages": messages });
        if json_mode {
            body["response_format"] = json!({ "type": "json_object" });
        }
        body.to_string()
    }

    async fn post(&self, body: String) -> Result<reqwest::Response, ReviewError> {
        self.auth(self.client.post(format!("{}/chat/completions", self.base)))
            .header("content-type", "application/json")
            .body(body)
            .send()
            .await
            .map_err(|e| http::transport_error(&e, self.local()))
    }
}

#[derive(Deserialize)]
struct ChatOut {
    #[serde(default)]
    choices: Vec<Choice>,
    #[serde(default)]
    usage: Option<UsageOut>,
}

#[derive(Deserialize)]
struct Choice {
    message: ChoiceMsg,
}

#[derive(Deserialize)]
struct ChoiceMsg {
    #[serde(default)]
    content: Option<String>,
}

#[derive(Deserialize)]
struct UsageOut {
    #[serde(default)]
    prompt_tokens: u64,
    #[serde(default)]
    completion_tokens: u64,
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

impl Provider for OpenAiCompat {
    fn encode(&self, req: &Request) -> String {
        self.body(req, true)
    }

    fn endpoint(&self) -> String {
        http::display_endpoint(&format!("{}/chat/completions", self.base))
    }

    fn complete<'a>(&'a self, req: &'a Request) -> BoxFuture<'a, Result<Response, ReviewError>> {
        Box::pin(async move {
            let local = self.local();
            let mut resp = self.post(self.body(req, true)).await?;
            // A server without JSON mode answers 400/422: ask again in plain text (plan §2.1).
            if matches!(resp.status().as_u16(), 400 | 422) {
                resp = self.post(self.body(req, false)).await?;
            }
            if !resp.status().is_success() {
                return Err(http::status_error(resp.status(), resp.headers()));
            }
            let body = http::read_body(resp, local).await?;
            let out: ChatOut =
                serde_json::from_str(&body).map_err(|_| ReviewError::InvalidOutput {
                    reason: "the server's answer was not a chat completion".into(),
                })?;
            let text = out
                .choices
                .into_iter()
                .next()
                .and_then(|c| c.message.content)
                .unwrap_or_default();
            let usage = out
                .usage
                .map(|u| Usage {
                    input_tokens: u.prompt_tokens,
                    output_tokens: u.completion_tokens,
                })
                .unwrap_or_default();
            Ok(Response { text, usage })
        })
    }

    fn test_connection(&self) -> BoxFuture<'_, Result<Vec<String>, ReviewError>> {
        Box::pin(async move {
            let local = self.local();
            let resp = self
                .auth(self.client.get(format!("{}/models", self.base)))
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
