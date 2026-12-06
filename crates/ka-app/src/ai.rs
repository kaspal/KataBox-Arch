//! AI review behind the Tauri commands (A9, ADRs 0033–0035): settings, the key, the payload
//! preview, sending, the cache and follow-up threads.
//!
//! - **Off by default.** Nothing here runs until the user picks a provider in Settings › AI, and
//!   nothing connects except `ai_run`, `ai_followup` and `test_ai_connection`, each started by the
//!   user. Opening the app, reading the config and building a preview make no request.
//! - **The key** goes from the UI to the keychain once (`set_ai_key`) and is read back only to
//!   build a request. No answer, error or stored row carries it: the UI learns `has_key` only.
//! - **The AI never changes a score.** Nothing here touches the judge, the simulator or
//!   content.db problem data; the run sent is the stored submission's (D10), not the UI's word.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use ka_core::{ComponentKind, Design};
use ka_review::contract::{self, AiOutput, Ctx, FollowupOut, GuideRef, caps};
use ka_review::http::{check_base_url, display_endpoint, host_of};
use ka_review::payload::{
    self, BriefText, DesignView, EdgeView, GuideCatalogue, NodeView, PayloadInput, RunView, Source,
    TestView, Turn, ZoneView,
};
use ka_review::provider::Provider;
use ka_review::{
    Feature, KeyId, KeyStore, KeychainFailure, ProviderConfig, ProviderKind, ReviewError, Secret,
    price, prompts, run,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::sync::watch;

use crate::{App, AppError, AppErrorCode, Result};

/// The Rust-only setting holding the AI config (never exported: not on the UI allow-list).
pub const AI_CONFIG_KEY: &str = "ai.config";
/// Debug builds: the fake provider's scenario (Settings › Developer). Never exported.
pub const AI_FAKE_KEY: &str = "dev.aiFake";

/// The longest question a user may type in a follow-up thread.
pub const MAX_QUESTION: usize = 1000;
/// The largest design an AI request takes, as JSON.
const MAX_DESIGN_BYTES: usize = 2 * 1024 * 1024;

/// A key store for when the shell has not set one: holds nothing and says so.
struct NoKeyStore;

impl KeyStore for NoKeyStore {
    fn get(&self, _: &KeyId) -> std::result::Result<Option<Secret>, ReviewError> {
        Ok(None)
    }
    fn set(&self, _: &KeyId, _: Secret) -> std::result::Result<(), ReviewError> {
        Err(ReviewError::Keychain(KeychainFailure::Unavailable))
    }
    fn delete(&self, _: &KeyId) -> std::result::Result<(), ReviewError> {
        Ok(())
    }
    fn available(&self) -> bool {
        false
    }
}

/// The app's AI state: the key store and the requests in flight (by the UI's request id).
pub struct AiState {
    keys: Arc<dyn KeyStore>,
    inflight: Mutex<HashMap<u32, watch::Sender<bool>>>,
    /// Anthropic's API base; tests point it at a local stub.
    anthropic_base: String,
}

impl Default for AiState {
    fn default() -> Self {
        AiState {
            keys: Arc::new(NoKeyStore),
            inflight: Mutex::new(HashMap::new()),
            anthropic_base: ka_review::anthropic::API_BASE.to_string(),
        }
    }
}

/// What Settings › AI stores. The key is not here: it's in the keychain.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct StoredConfig {
    provider: Option<String>,
    model: String,
    base_url: Option<String>,
    connect_timeout_s: u32,
    total_timeout_s: u32,
    preview_skip: bool,
}

impl Default for StoredConfig {
    fn default() -> Self {
        StoredConfig {
            provider: None,
            model: ka_review::anthropic::DEFAULT_MODEL.to_string(),
            base_url: None,
            connect_timeout_s: ProviderConfig::DEFAULT_CONNECT.as_secs() as u32,
            total_timeout_s: ProviderConfig::DEFAULT_TOTAL.as_secs() as u32,
            preview_skip: false,
        }
    }
}

/// An Anthropic model the picker offers, with its list price (US dollars per million tokens).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiModelPreset {
    pub id: String,
    /// "balanced", "cheapest" or "deepest" (an i18n key).
    pub hint: String,
    pub input_usd: Option<f64>,
    pub output_usd: Option<f64>,
}

/// An OpenAI-compatible server the picker offers.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiServerPreset {
    pub id: String,
    pub base_url: String,
}

/// Settings › AI as the UI sees it. Never the key: only whether one is stored.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiConfig {
    /// `anthropic` or `openai-compat`; None while AI is off (the default).
    pub provider: Option<String>,
    pub model: String,
    pub base_url: Option<String>,
    pub connect_timeout_s: u32,
    pub total_timeout_s: u32,
    /// "Don't show the preview again".
    pub preview_skip: bool,
    pub has_key: bool,
    /// False where the system has no keychain this release can use.
    pub keychain_available: bool,
    /// Debug builds: the fake provider's scenario, when one is chosen. Always None in release.
    pub fake: Option<String>,
    /// Debug builds: the scenarios Settings › Developer offers. Empty in release.
    pub fake_scenarios: Vec<String>,
    pub models: Vec<AiModelPreset>,
    pub servers: Vec<AiServerPreset>,
}

/// What Settings › AI sends to save.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiConfigInput {
    pub provider: Option<String>,
    pub model: String,
    pub base_url: Option<String>,
    pub connect_timeout_s: u32,
    pub total_timeout_s: u32,
    pub preview_skip: bool,
}

/// "Test connection": the endpoint checked and the models the server lists.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiConnection {
    pub endpoint: String,
    pub models: Vec<String>,
}

/// One card's load in a Sandbox run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NodeLoad {
    pub node: String,
    pub utilisation: f64,
}

/// The Sandbox's run panel numbers (there's no submission there). Checked and trimmed in Rust.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SandboxRunSummary {
    pub p95_ms: f64,
    pub p99_ms: f64,
    pub error_rate: f64,
    pub throughput_rps: f64,
    pub cost_month: f64,
    /// The busiest cards (at most 5 are kept).
    pub busiest: Vec<NodeLoad>,
    /// Cards the run marked as bottlenecks.
    pub bottlenecks: Vec<String>,
}

/// A review or explanation request.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiRequest {
    /// `review` or `explain`.
    pub feature: String,
    /// None in the Sandbox.
    pub problem_id: Option<String>,
    pub design: Design,
    /// Solve: the submission whose results are sent (read from user.db, never from the UI).
    pub submission_id: Option<i64>,
    /// Sandbox: the run panel's numbers.
    pub sandbox_run: Option<SandboxRunSummary>,
    /// The UI language: en, es or pt-BR.
    pub lang: String,
}

/// Exactly what would be sent, before anything is.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiPreview {
    pub feature: String,
    pub provider: String,
    pub model: String,
    /// `scheme://host/path`; the API-key header is named in the UI, never shown.
    pub endpoint: String,
    /// The exact JSON body.
    pub body: String,
    /// About how many input tokens (a heuristic).
    pub est_input_tokens: u32,
    pub max_output_tokens: u32,
    /// At most this much (Anthropic models with a listed price only).
    pub est_cost_usd: Option<f64>,
    /// A stored answer exists for these exact inputs: sending would reuse it.
    pub cached: bool,
}

/// A validated answer, fresh or from the cache.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiOutcome {
    pub response_id: i64,
    pub cached: bool,
    pub output: AiOutput,
    pub provider: String,
    pub model: String,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cost_usd: Option<f64>,
    pub created_at: i64,
    /// The hash of the design it is about: the UI marks the answer stale when the canvas moves on.
    pub design_hash: String,
}

/// One turn of a follow-up thread.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiTurn {
    pub ai: bool,
    /// The user's words, or the model's answer.
    pub text: String,
    pub nodes: Vec<String>,
    pub guide: Option<GuideRef>,
    pub created_at: i64,
}

/// A follow-up question on one of a review's questions.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiFollowupRequest {
    pub response_id: i64,
    /// Which of the review's follow-up questions (0–2).
    pub question: u32,
    pub text: String,
    /// The same inputs as the review (the design must still be the reviewed one).
    pub request: AiRequest,
}

/// Tokens spent per provider and model, with the cost where the model has a listed price.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiUsage {
    pub provider: String,
    pub model: String,
    pub requests: i64,
    pub input_tokens: i64,
    pub output_tokens: i64,
    pub cost_usd: Option<f64>,
}

/// Maps a review error to its stable code. The message never holds the key: `ReviewError`
/// has no variant that could carry it.
pub fn ai_error(e: ReviewError) -> AppError {
    let code = match &e {
        ReviewError::NotConfigured => AppErrorCode::AiNotConfigured,
        ReviewError::NoKey => AppErrorCode::AiNoKey,
        ReviewError::BadKey => AppErrorCode::AiBadKey,
        ReviewError::RateLimited { .. } => AppErrorCode::AiRateLimited,
        ReviewError::Server { .. } => AppErrorCode::AiServer,
        ReviewError::BadRequest { .. } => AppErrorCode::AiBadRequest,
        ReviewError::Timeout => AppErrorCode::AiTimeout,
        ReviewError::Cancelled => AppErrorCode::AiCancelled,
        ReviewError::Unreachable { local: true } => AppErrorCode::AiUnreachableLocal,
        ReviewError::Unreachable { local: false } => AppErrorCode::AiUnreachable,
        ReviewError::InvalidOutput { .. } => AppErrorCode::AiInvalidOutput,
        ReviewError::UrlNotAllowed => AppErrorCode::AiUrlNotAllowed,
        ReviewError::Keychain(_) => AppErrorCode::AiKeychain,
    };
    AppError::new(code, e.to_string())
}

fn invalid(msg: impl Into<String>) -> AppError {
    AppError::new(AppErrorCode::InvalidInput, msg)
}

/// The serde id of a registry enum (`ComponentKind`, `Flavour`, `GroupKind`, `Protocol`).
fn sid<T: Serialize>(t: &T) -> String {
    serde_json::to_value(t)
        .ok()
        .and_then(|v| v.as_str().map(str::to_owned))
        .unwrap_or_default()
}

fn text_ok(s: &str, max: usize) -> bool {
    !s.is_empty() && s.chars().count() <= max && !s.chars().any(char::is_control)
}

/// The view of a design the model sees: no positions, viewport, name, file or design id.
pub fn design_view(design: &Design, registry: &ka_core::Registry) -> DesignView {
    let groups: HashMap<&str, &ka_core::design::Group> =
        design.groups.iter().map(|g| (g.id.as_str(), g)).collect();
    let nodes = design
        .nodes
        .iter()
        .map(|n| {
            let spec = registry.kind(n.kind);
            let flavour = spec.flavour(n.flavour);
            let hidden: &[String] = flavour.map(|f| f.hidden_props.as_slice()).unwrap_or(&[]);
            let mut props: BTreeMap<String, Value> = BTreeMap::new();
            for p in &spec.props {
                if hidden.contains(&p.key) {
                    continue;
                }
                let v = n
                    .props
                    .get(&p.key)
                    .or_else(|| {
                        flavour.and_then(|f| {
                            f.overrides
                                .iter()
                                .find(|o| o.key == p.key)
                                .map(|o| &o.value)
                        })
                    })
                    .unwrap_or(&p.default);
                props.insert(
                    p.key.clone(),
                    serde_json::to_value(v).unwrap_or(Value::Null),
                );
            }
            NodeView {
                id: n.id.clone(),
                kind: n.kind.id().to_string(),
                flavour: sid(&n.flavour),
                label: n.label.clone(),
                zone: n
                    .group_id
                    .as_deref()
                    .and_then(|g| groups.get(g))
                    .map(|g| g.label.clone()),
                props,
            }
        })
        .collect();
    DesignView {
        nodes,
        edges: design
            .edges
            .iter()
            .map(|e| EdgeView {
                from: e.from.clone(),
                to: e.to.clone(),
                protocol: sid(&e.protocol),
            })
            .collect(),
        zones: design
            .groups
            .iter()
            .map(|g| ZoneView {
                id: g.id.clone(),
                kind: sid(&g.kind),
                label: g.label.clone(),
                region_tag: g.region_tag.clone(),
                parent: g.parent_id.clone(),
            })
            .collect(),
        notes: design.notes.iter().map(|n| n.text.clone()).collect(),
    }
    .normalised()
}

fn pick<'a>(lang: &str, en: &'a str, es: &'a str, pt: Option<&'a str>) -> &'a str {
    match lang {
        "es" => es,
        "pt-BR" => pt.unwrap_or(en),
        _ => en,
    }
}

/// Everything one request is built from, gathered from trusted sources.
struct Prepared {
    feature: Feature,
    input: PayloadInput,
    ctx: Ctx,
    run_ref: Option<String>,
    problem_id: Option<String>,
}

impl App {
    /// The shell passes the system keychain; tests pass a `MemoryKeyStore`.
    pub fn set_key_store(&mut self, keys: Arc<dyn KeyStore>) {
        self.ai.keys = keys;
    }

    #[cfg(test)]
    pub(crate) fn set_anthropic_base(&mut self, base: &str) {
        self.ai.anthropic_base = base.to_string();
    }

    async fn stored_ai_config(&self) -> Result<StoredConfig> {
        Ok(self
            .user
            .get_setting(AI_CONFIG_KEY)
            .await?
            .and_then(|v| serde_json::from_value(v).ok())
            .unwrap_or_default())
    }

    /// The fake provider's scenario, in a debug build with dev data only.
    #[cfg(debug_assertions)]
    async fn fake_scenario(&self) -> Result<Option<ka_review::fake::FakeScenario>> {
        if !self.info.dev_data {
            return Ok(None);
        }
        Ok(self
            .user
            .get_setting(AI_FAKE_KEY)
            .await?
            .and_then(|v| v.as_str().and_then(ka_review::fake::FakeScenario::parse)))
    }

    fn key_id(sc: &StoredConfig) -> Option<KeyId> {
        match sc.provider.as_deref()? {
            "anthropic" => Some(KeyId::Anthropic),
            "openai-compat" => Some(KeyId::OpenAiCompat {
                host: host_of(sc.base_url.as_deref()?)?,
            }),
            _ => None,
        }
    }

    pub async fn ai_config(&self) -> Result<AiConfig> {
        let sc = self.stored_ai_config().await?;
        let keys = &self.ai.keys;
        let has_key = Self::key_id(&sc).is_some_and(|id| keys.has(&id).unwrap_or(false));
        #[cfg(debug_assertions)]
        let (fake, fake_scenarios) = (
            self.fake_scenario().await?.map(|s| s.id().to_string()),
            if self.info.dev_data {
                ka_review::fake::FakeScenario::ALL
                    .iter()
                    .map(|s| s.id().to_string())
                    .collect()
            } else {
                Vec::new()
            },
        );
        #[cfg(not(debug_assertions))]
        let (fake, fake_scenarios) = (None, Vec::new());
        Ok(AiConfig {
            provider: sc.provider,
            model: sc.model,
            base_url: sc.base_url,
            connect_timeout_s: sc.connect_timeout_s,
            total_timeout_s: sc.total_timeout_s,
            preview_skip: sc.preview_skip,
            has_key,
            keychain_available: keys.available(),
            fake,
            fake_scenarios,
            models: ka_review::anthropic::PRESETS
                .iter()
                .map(|(id, hint)| AiModelPreset {
                    id: (*id).into(),
                    hint: (*hint).into(),
                    input_usd: price::price(id).map(|p| p.0),
                    output_usd: price::price(id).map(|p| p.1),
                })
                .collect(),
            servers: ka_review::openai::PRESETS
                .iter()
                .map(|(id, url)| AiServerPreset {
                    id: (*id).into(),
                    base_url: (*url).into(),
                })
                .collect(),
        })
    }

    /// Saves Settings › AI. Checks the provider, model, URL rule and timeouts; makes no request.
    pub async fn set_ai_config(&self, input: AiConfigInput) -> Result<AiConfig> {
        let provider = match input.provider.as_deref() {
            None => None,
            Some(p @ ("anthropic" | "openai-compat")) => Some(p.to_string()),
            Some(_) => return Err(invalid("unknown AI provider")),
        };
        let model = input.model.trim().to_string();
        if !text_ok(&model, 200) {
            return Err(invalid("the model name is empty, too long or not text"));
        }
        if !(1..=60).contains(&input.connect_timeout_s)
            || !(5..=600).contains(&input.total_timeout_s)
        {
            return Err(invalid("timeouts out of range"));
        }
        let base_url = match (provider.as_deref(), input.base_url.as_deref()) {
            (Some("openai-compat"), Some(u)) => Some(check_base_url(u.trim()).map_err(ai_error)?),
            (Some("openai-compat"), None) => {
                return Err(ai_error(ReviewError::UrlNotAllowed));
            }
            // Anthropic always uses its own API; a URL kept while AI is off is checked too.
            (None, Some(u)) if !u.trim().is_empty() => {
                Some(check_base_url(u.trim()).map_err(ai_error)?)
            }
            _ => None,
        };
        let sc = StoredConfig {
            provider,
            model,
            base_url,
            connect_timeout_s: input.connect_timeout_s,
            total_timeout_s: input.total_timeout_s,
            preview_skip: input.preview_skip,
        };
        self.user
            .set_setting(
                AI_CONFIG_KEY,
                &serde_json::to_value(&sc).unwrap_or(Value::Null),
            )
            .await?;
        self.ai_config().await
    }

    /// Debug builds with dev data: choose the fake provider's scenario (None: off).
    pub async fn set_ai_fake(&self, scenario: Option<String>) -> Result<AiConfig> {
        #[cfg(debug_assertions)]
        if self.info.dev_data {
            match scenario.as_deref() {
                None => self.user.set_setting(AI_FAKE_KEY, &Value::Null).await?,
                Some(s) if ka_review::fake::FakeScenario::parse(s).is_some() => {
                    self.user.set_setting(AI_FAKE_KEY, &json!(s)).await?
                }
                Some(_) => return Err(invalid("unknown fake scenario")),
            }
            return self.ai_config().await;
        }
        let _ = scenario;
        Err(AppError::new(
            AppErrorCode::DevOnly,
            "the fake AI provider exists only in development builds",
        ))
    }

    /// Stores the key for the current provider in the keychain. Returns the config (`has_key`).
    pub async fn set_ai_key(&self, key: String) -> Result<AiConfig> {
        let sc = self.stored_ai_config().await?;
        let id = Self::key_id(&sc).ok_or_else(|| ai_error(ReviewError::NotConfigured))?;
        let secret = Secret::new(&key).map_err(ai_error)?;
        drop(key);
        self.ai.keys.set(&id, secret).map_err(ai_error)?;
        self.ai_config().await
    }

    pub async fn remove_ai_key(&self) -> Result<AiConfig> {
        let sc = self.stored_ai_config().await?;
        if let Some(id) = Self::key_id(&sc) {
            self.ai.keys.delete(&id).map_err(ai_error)?;
        }
        self.ai_config().await
    }

    /// Turns "don't show the preview again" back off.
    pub async fn reset_ai_previews(&self) -> Result<AiConfig> {
        let mut sc = self.stored_ai_config().await?;
        sc.preview_skip = false;
        self.user
            .set_setting(
                AI_CONFIG_KEY,
                &serde_json::to_value(&sc).unwrap_or(Value::Null),
            )
            .await?;
        self.ai_config().await
    }

    /// The provider for the current config. `need_key`: refuse without a stored key where the
    /// provider needs one (a preview doesn't: it never sends).
    async fn ai_provider(&self, need_key: bool) -> Result<(Box<dyn Provider>, String, String)> {
        #[cfg(debug_assertions)]
        if let Some(s) = self.fake_scenario().await? {
            #[cfg(test)]
            let p = ka_review::fake::FakeProvider::instant(s);
            #[cfg(not(test))]
            let p = ka_review::fake::FakeProvider::new(s);
            return Ok((Box::new(p), "fake".into(), "fake".into()));
        }
        let sc = self.stored_ai_config().await?;
        let provider = sc
            .provider
            .clone()
            .ok_or_else(|| ai_error(ReviewError::NotConfigured))?;
        let kind = match provider.as_str() {
            "anthropic" => ProviderKind::Anthropic,
            _ => ProviderKind::OpenAiCompat,
        };
        let cfg = ProviderConfig {
            kind,
            model: sc.model.clone(),
            base_url: sc.base_url.clone(),
            connect_timeout: Duration::from_secs(sc.connect_timeout_s.into()),
            total_timeout: Duration::from_secs(sc.total_timeout_s.into()),
        };
        let id = Self::key_id(&sc).ok_or_else(|| ai_error(ReviewError::NotConfigured))?;
        let key = self.ai.keys.get(&id).map_err(ai_error)?;
        let p: Box<dyn Provider> = match kind {
            ProviderKind::Anthropic => {
                let key = match key {
                    Some(k) => k,
                    None if need_key => return Err(ai_error(ReviewError::NoKey)),
                    // The preview only encodes; this placeholder is never sent.
                    None => Secret::new("preview-only").map_err(ai_error)?,
                };
                Box::new(
                    ka_review::anthropic::Anthropic::new(&cfg, key, &self.ai.anthropic_base)
                        .map_err(ai_error)?,
                )
            }
            _ => {
                let base = sc
                    .base_url
                    .as_deref()
                    .ok_or_else(|| ai_error(ReviewError::NotConfigured))?;
                Box::new(ka_review::openai::OpenAiCompat::new(&cfg, key, base).map_err(ai_error)?)
            }
        };
        Ok((p, provider, sc.model))
    }

    /// "Test connection": lists the server's models without spending tokens.
    pub async fn test_ai_connection(&self) -> Result<AiConnection> {
        let (p, _, _) = self.ai_provider(true).await?;
        let models = p.test_connection().await.map_err(ai_error)?;
        Ok(AiConnection {
            endpoint: display_endpoint(&p.endpoint()),
            models,
        })
    }

    fn check_design(&self, design: &Design) -> Result<()> {
        let l = &self.registry.limits;
        let size = serde_json::to_string(design).map_or(usize::MAX, |s| s.len());
        if size > MAX_DESIGN_BYTES
            || design.nodes.len() > l.max_nodes as usize
            || design.edges.len() > l.max_edges as usize
            || design.groups.len() > l.max_groups as usize
            || design.notes.len() > l.max_notes as usize
        {
            return Err(AppError::new(
                AppErrorCode::InvalidDesign,
                "the design is too large to send",
            ));
        }
        Ok(())
    }

    /// The Sandbox numbers, checked: finite, in range, only cards of this design, at most 5.
    fn sandbox_run(s: &SandboxRunSummary, nodes: &HashSet<String>) -> Result<Value> {
        let finite = |x: f64, max: f64| x.is_finite() && (0.0..=max).contains(&x);
        if !finite(s.p95_ms, 1e7)
            || !finite(s.p99_ms, 1e7)
            || !finite(s.error_rate, 1.0)
            || !finite(s.throughput_rps, 1e9)
            || !finite(s.cost_month, 1e9)
            || s.busiest.len() > 50
            || s.bottlenecks.len() > 50
        {
            return Err(invalid("the run summary is out of range"));
        }
        let busiest: Vec<&NodeLoad> = s
            .busiest
            .iter()
            .filter(|b| nodes.contains(&b.node) && finite(b.utilisation, 10.0))
            .take(5)
            .collect();
        let bottlenecks: Vec<&String> = s
            .bottlenecks
            .iter()
            .filter(|b| nodes.contains(*b))
            .take(5)
            .collect();
        Ok(json!({
            "p95_ms": s.p95_ms, "p99_ms": s.p99_ms, "error_rate": s.error_rate,
            "throughput_rps": s.throughput_rps, "cost_month": s.cost_month,
            "busiest": busiest, "bottlenecks": bottlenecks,
        }))
    }

    /// Gathers a request's inputs: the brief from content in the app language, the design, the
    /// stored submission (or the Sandbox numbers) and the Guide pitfalls of the kinds in use.
    async fn prepare(&self, req: &AiRequest, feature: Feature) -> Result<Prepared> {
        if !crate::UI_LANGS.contains(&req.lang.as_str()) {
            return Err(invalid("unknown language"));
        }
        self.check_design(&req.design)?;
        let lang = req.lang.as_str();
        let design = design_view(&req.design, &self.registry);
        let nodes: HashSet<String> = design.nodes.iter().map(|n| n.id.clone()).collect();

        let brief = match &req.problem_id {
            Some(id) => {
                let b = self.problem_brief(id).await?;
                let s = &b.summary;
                Some(BriefText {
                    problem_id: id.clone(),
                    title: pick(lang, &s.title_en, &s.title_es, s.title_pt.as_deref()).into(),
                    text: pick(
                        lang,
                        &b.statement_en,
                        &b.statement_es,
                        b.statement_pt.as_deref(),
                    )
                    .into(),
                    source: match &s.pack {
                        Some(_) => {
                            Source::Pack(id.split_once("--").map(|(p, _)| p).unwrap_or(id).into())
                        }
                        None => Source::App,
                    },
                })
            }
            None => None,
        };

        let (run, run_ref) = match (req.submission_id, &req.sandbox_run) {
            (Some(sub_id), _) => {
                let sub =
                    self.user.submission(sub_id).await?.ok_or_else(|| {
                        AppError::new(AppErrorCode::NotFound, "no such submission")
                    })?;
                if Some(&sub.summary.problem_id) != req.problem_id.as_ref() {
                    return Err(invalid("that submission is for another problem"));
                }
                let j: ka_judge::Judgement = serde_json::from_str(&sub.results)
                    .map_err(|e| AppError::new(AppErrorCode::Store, format!("results: {e}")))?;
                let tests = j
                    .tests
                    .iter()
                    .map(|t| TestView {
                        name: if lang == "es" {
                            t.name_es.clone()
                        } else {
                            t.name.clone()
                        },
                        hidden: t.hidden,
                        verdict: sid(&t.verdict),
                        metrics: Some(json!({
                            "p95_ms": t.p95_ms, "p99_ms": t.p99_ms, "error_rate": t.error_rate,
                            "availability": t.availability, "stale_rate": t.stale_rate,
                            "throughput_rps": t.throughput_rps, "cost_month": t.cost_month,
                            "bottleneck": t.bottleneck.as_ref().map(|b| json!({
                                "node": b.node, "reason": sid(&b.reason), "utilisation": b.utilisation,
                            })),
                        })),
                    })
                    .collect();
                let run = RunView {
                    verdict: Some(sid(&j.verdict)),
                    score: Some(json!({
                        "total": j.score.total, "correctness": j.score.correctness,
                        "cost": j.score.cost, "latency": j.score.latency,
                        "cost_month": j.cost_month,
                    })),
                    tests,
                    sandbox: None,
                }
                .safe();
                (Some(run), Some(format!("submission:{sub_id}")))
            }
            (None, Some(s)) => {
                let v = Self::sandbox_run(s, &nodes)?;
                let r = format!("sandbox:{}", payload::digest(&v.to_string()));
                (
                    Some(RunView {
                        verdict: None,
                        score: None,
                        tests: Vec::new(),
                        sandbox: Some(v),
                    }),
                    Some(r),
                )
            }
            (None, None) => (None, None),
        };

        let (guide, guide_counts) = self.guide_catalogue(&req.design, lang).await;
        Ok(Prepared {
            feature,
            input: PayloadInput {
                feature,
                lang: lang.into(),
                brief,
                design,
                run,
                guide,
                review: None,
                thread: Vec::new(),
                interview: None,
                links: Default::default(),
            },
            ctx: Ctx {
                nodes,
                guide: guide_counts,
                lessons: HashSet::new(),
                problems: HashSet::new(),
            },
            run_ref,
            problem_id: req.problem_id.clone(),
        })
    }

    /// The pitfall titles of the kinds in the design, for Guide links. Without content.db the
    /// model simply gets none to link.
    async fn guide_catalogue(
        &self,
        design: &Design,
        lang: &str,
    ) -> (GuideCatalogue, HashMap<String, u16>) {
        let mut kinds: Vec<ComponentKind> = design.nodes.iter().map(|n| n.kind).collect();
        kinds.sort_by_key(|k| k.id());
        kinds.dedup();
        let mut cat = GuideCatalogue::default();
        let mut counts = HashMap::new();
        let Ok(content) = self.content() else {
            return (cat, counts);
        };
        for k in kinds {
            let Ok(Some(row)) = content.guide_entry(k.id()).await else {
                continue;
            };
            let Ok(entry) = serde_json::from_str::<ka_core::guide::GuideEntry>(&row.entry) else {
                continue;
            };
            let titles: Vec<String> = entry
                .pitfalls
                .iter()
                .map(|p| {
                    if lang == "es" {
                        p.title_es.clone()
                    } else {
                        p.title.clone()
                    }
                })
                .collect();
            counts.insert(k.id().to_string(), titles.len() as u16);
            cat.kinds.insert(k.id().to_string(), titles);
        }
        (cat, counts)
    }

    fn parse_feature(f: &str) -> Result<Feature> {
        match f {
            "review" => Ok(Feature::Review),
            "explain" => Ok(Feature::Explain),
            _ => Err(invalid("unknown AI feature")),
        }
    }

    fn cache_key_of(p: &Prepared, provider: &str, model: &str, design_hash: &str) -> String {
        payload::cache_key(
            prompts::version(p.feature),
            provider,
            model,
            design_hash,
            p.problem_id.as_deref(),
            p.run_ref.as_deref(),
            &p.input.lang,
            p.feature,
            &p.input.thread,
        )
    }

    /// The exact request a review or explanation would send. Makes no request.
    pub async fn ai_preview(&self, req: AiRequest) -> Result<AiPreview> {
        let feature = Self::parse_feature(&req.feature)?;
        let prepared = self.prepare(&req, feature).await?;
        let (p, provider, model) = self.ai_provider(false).await?;
        let built = payload::build(&prepared.input);
        let body = p.encode(&built.request);
        let key = Self::cache_key_of(&prepared, &provider, &model, &built.design_hash);
        let cached = self.user.ai_response_by_key(&key).await?.is_some();
        let est = payload::estimate_tokens(&body);
        let max_out = built.request.max_tokens;
        Ok(AiPreview {
            feature: feature.id().into(),
            endpoint: display_endpoint(&p.endpoint()),
            est_input_tokens: u32::try_from(est).unwrap_or(u32::MAX),
            max_output_tokens: max_out,
            est_cost_usd: if provider == "anthropic" {
                price::cost(&model, est, max_out.into())
            } else {
                None
            },
            provider,
            model,
            body,
            cached,
        })
    }

    fn outcome(&self, row: &ka_store::AiResponseRow, output: AiOutput, cached: bool) -> AiOutcome {
        AiOutcome {
            response_id: row.id,
            cached,
            output,
            cost_usd: price::cost(
                &row.model,
                row.input_tokens.max(0) as u64,
                row.output_tokens.max(0) as u64,
            ),
            provider: row.provider.clone(),
            model: row.model.clone(),
            input_tokens: row.input_tokens,
            output_tokens: row.output_tokens,
            created_at: row.created_at,
            design_hash: row.design_hash.clone(),
        }
    }

    /// A stored answer, parsed and validated again (it may have come from an imported file).
    fn stored_output(row: &ka_store::AiResponseRow, ctx: &Ctx) -> Option<AiOutput> {
        let out: AiOutput = serde_json::from_str(&row.output).ok()?;
        (out.feature().id() == row.feature && contract::validate(&out, ctx).is_empty())
            .then_some(out)
    }

    /// Registers a request so `ai_cancel` can stop it.
    fn begin(&self, request_id: u32) -> Result<watch::Receiver<bool>> {
        let (tx, rx) = run::cancel_pair();
        let mut m = self.ai.inflight.lock().unwrap_or_else(|e| e.into_inner());
        if m.contains_key(&request_id) {
            return Err(invalid("that request id is in use"));
        }
        m.insert(request_id, tx);
        Ok(rx)
    }

    fn end(&self, request_id: u32) {
        self.ai
            .inflight
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&request_id);
    }

    pub fn ai_cancel(&self, request_id: u32) {
        if let Some(tx) = self
            .ai
            .inflight
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&request_id)
        {
            let _ = tx.send(true);
        }
    }

    /// Sends a review or explanation (or reuses the stored answer for the same inputs unless
    /// `force`, "Review again"). Only the user starts this.
    pub async fn ai_run(&self, req: AiRequest, request_id: u32, force: bool) -> Result<AiOutcome> {
        let feature = Self::parse_feature(&req.feature)?;
        let prepared = self.prepare(&req, feature).await?;
        let (p, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&prepared.input);
        let key = Self::cache_key_of(&prepared, &provider, &model, &built.design_hash);
        if !force
            && let Some(row) = self.user.ai_response_by_key(&key).await?
            && let Some(out) = Self::stored_output(&row, &prepared.ctx)
        {
            return Ok(self.outcome(&row, out, true));
        }
        let cancel = self.begin(request_id)?;
        let result =
            run::complete_validated(p.as_ref(), &built.request, &prepared.ctx, cancel).await;
        self.end(request_id);
        let mut done = result.map_err(ai_error)?;
        // Whether "at peak" is an estimate is a fact the app knows, not the model's call.
        if let AiOutput::Explain(e) = &mut done.output {
            e.peak.estimated = prepared.run_ref.is_none();
        }
        let output = serde_json::to_string(&done.output)
            .map_err(|e| AppError::new(AppErrorCode::Internal, e.to_string()))?;
        let (input_tokens, output_tokens) = (
            i64::try_from(done.usage.input_tokens).unwrap_or(i64::MAX),
            i64::try_from(done.usage.output_tokens).unwrap_or(i64::MAX),
        );
        let id = self
            .user
            .put_ai_response(&ka_store::NewAiResponse {
                cache_key: &key,
                feature: feature.id(),
                provider: &provider,
                model: &model,
                prompt_version: prompts::version(feature).into(),
                problem_id: prepared.problem_id.as_deref(),
                design_hash: &built.design_hash,
                run_ref: prepared.run_ref.as_deref(),
                lang: &prepared.input.lang,
                output: &output,
                input_tokens,
                output_tokens,
            })
            .await?;
        self.user
            .add_ai_usage(&provider, &model, input_tokens, output_tokens)
            .await?;
        let row =
            self.user.ai_response(id).await?.ok_or_else(|| {
                AppError::new(AppErrorCode::Store, "the stored answer is missing")
            })?;
        Ok(self.outcome(&row, done.output, false))
    }

    /// The newest stored answer of a feature for this problem (or the Sandbox) and design, so
    /// reopening Results shows it without a request.
    pub async fn ai_latest(
        &self,
        feature: String,
        problem_id: Option<String>,
        design: Design,
    ) -> Result<Option<AiOutcome>> {
        let feature = Self::parse_feature(&feature)?;
        self.check_design(&design)?;
        let view = design_view(&design, &self.registry);
        let Some(row) = self
            .user
            .ai_latest_response(feature.id(), problem_id.as_deref(), &view.hash())
            .await?
        else {
            return Ok(None);
        };
        let (_, guide) = self.guide_catalogue(&design, "en").await;
        let ctx = Ctx {
            nodes: view.nodes.iter().map(|n| n.id.clone()).collect(),
            guide,
            lessons: HashSet::new(),
            problems: HashSet::new(),
        };
        Ok(Self::stored_output(&row, &ctx).map(|out| self.outcome(&row, out, true)))
    }

    fn turn(row: &ka_store::AiTurnRow) -> AiTurn {
        if row.role == "ai"
            && let Ok(f) = serde_json::from_str::<FollowupOut>(contract::extract_json(&row.text))
        {
            return AiTurn {
                ai: true,
                text: f.answer,
                nodes: f.nodes,
                guide: f.guide,
                created_at: row.created_at,
            };
        }
        AiTurn {
            ai: row.role == "ai",
            text: row.text.clone(),
            nodes: Vec::new(),
            guide: None,
            created_at: row.created_at,
        }
    }

    pub async fn ai_thread(&self, response_id: i64, question: u32) -> Result<Vec<AiTurn>> {
        Ok(self
            .user
            .ai_thread_turns(response_id, question.into())
            .await?
            .iter()
            .map(Self::turn)
            .collect())
    }

    /// Asks about one of a review's follow-up questions (at most three exchanges per question).
    pub async fn ai_followup(&self, f: AiFollowupRequest, request_id: u32) -> Result<AiTurn> {
        let text = f.text.trim().to_string();
        if text.is_empty()
            || text.chars().count() > MAX_QUESTION
            || text.chars().any(|c| c.is_control() && c != '\n')
        {
            return Err(invalid("the question is empty, too long or not text"));
        }
        let row = self
            .user
            .ai_response(f.response_id)
            .await?
            .ok_or_else(|| AppError::new(AppErrorCode::NotFound, "no such review"))?;
        if row.feature != "review" || f.request.feature != "review" {
            return Err(invalid("follow-ups belong to reviews"));
        }
        let mut prepared = self.prepare(&f.request, Feature::Review).await?;
        if prepared.input.design.hash() != row.design_hash || prepared.problem_id != row.problem_id
        {
            return Err(invalid("the design changed since the review"));
        }
        let Some(AiOutput::Review(review)) = Self::stored_output(&row, &prepared.ctx) else {
            return Err(AppError::new(
                AppErrorCode::Store,
                "the review can't be read",
            ));
        };
        let question = review
            .followups
            .get(f.question as usize)
            .ok_or_else(|| invalid("no such follow-up question"))?
            .clone();
        let stored = self
            .user
            .ai_thread_turns(f.response_id, f.question.into())
            .await?;
        if stored.len() + 2 > caps::THREAD_TURNS {
            return Err(invalid("this thread is full"));
        }
        let mut thread: Vec<Turn> = stored
            .iter()
            .map(|t| Turn {
                ai: t.role == "ai",
                text: t.text.clone(),
            })
            .collect();
        thread.push(Turn {
            ai: false,
            text: text.clone(),
        });
        // The first user turn names the question it's about.
        if let Some(first) = thread.iter_mut().find(|t| !t.ai) {
            first.text = format!("Follow-up question: {question}\n\n{}", first.text);
        }
        prepared.feature = Feature::Followup;
        prepared.input.feature = Feature::Followup;
        prepared.input.review = Some(row.output.clone());
        prepared.input.thread = thread;
        let (p, provider, model) = self.ai_provider(true).await?;
        let built = payload::build(&prepared.input);
        let cancel = self.begin(request_id)?;
        let result =
            run::complete_validated(p.as_ref(), &built.request, &prepared.ctx, cancel).await;
        self.end(request_id);
        let done = result.map_err(ai_error)?;
        self.user
            .push_ai_thread_turns(
                f.response_id,
                f.question.into(),
                &[("user", text.as_str()), ("ai", done.text.as_str())],
            )
            .await?;
        self.user
            .add_ai_usage(
                &provider,
                &model,
                i64::try_from(done.usage.input_tokens).unwrap_or(i64::MAX),
                i64::try_from(done.usage.output_tokens).unwrap_or(i64::MAX),
            )
            .await?;
        let AiOutput::Followup(out) = done.output else {
            return Err(ai_error(ReviewError::InvalidOutput {
                reason: "not a follow-up".into(),
            }));
        };
        Ok(AiTurn {
            ai: true,
            text: out.answer,
            nodes: out.nodes,
            guide: out.guide,
            created_at: crate::now_ms(),
        })
    }

    pub async fn ai_usage(&self) -> Result<Vec<AiUsage>> {
        Ok(self
            .user
            .ai_usage()
            .await?
            .into_iter()
            .map(|u| AiUsage {
                cost_usd: price::cost(
                    &u.model,
                    u.input_tokens.max(0) as u64,
                    u.output_tokens.max(0) as u64,
                ),
                provider: u.provider,
                model: u.model,
                requests: u.requests,
                input_tokens: u.input_tokens,
                output_tokens: u.output_tokens,
            })
            .collect())
    }

    /// Deletes reviews, explanations, threads and interviews. The key and the token counter stay.
    pub async fn clear_ai_history(&self) -> Result<()> {
        Ok(self.user.clear_ai_history().await?)
    }
}

#[path = "ai_interview.rs"]
mod interview;
pub use interview::{AiInterview, AiInterviewSummary, AiInterviewTurn, AiPause, MAX_ANSWER};

#[cfg(test)]
#[path = "ai_tests.rs"]
mod tests;
