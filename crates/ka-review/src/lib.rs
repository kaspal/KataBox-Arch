//! KataBox Arch AI review (A9; ADRs 0033–0036).
//!
//! Opt-in, with the user's own Anthropic key or any OpenAI-compatible server (Ollama, LM Studio,
//! OpenAI, a custom URL). The AI explains and challenges a design; **it never changes a score**,
//! and nothing here touches the judge, the simulator or problem data.
//!
//! - [`provider`]: the provider trait; [`anthropic`] and [`openai`] are the two real providers.
//! - [`keys`]: keys in the OS keychain; the UI only ever learns whether one is stored.
//! - [`payload`]: what is sent, built from trusted inputs, with user and pack text fenced as data.
//! - [`contract`]: the output shapes, validated against the design and content.db.
//! - [`run`]: send, validate, one repair turn, cancel.
//! - [`prompts`]: the versioned prompts in `content/review/`.
//! - [`eval`]: the eval set's cases, scorer and report (A9.5; `ka-review eval`).
//!
//! Requests happen only when the user starts one: nothing here runs at startup or in the
//! background.

pub mod anthropic;
pub mod contract;
pub mod error;
pub mod eval;
#[cfg(debug_assertions)]
pub mod fake;
pub mod http;
pub mod keys;
pub mod openai;
pub mod payload;
pub mod price;
pub mod prompts;
pub mod provider;
pub mod run;

pub use contract::{AiOutput, Ctx};
pub use error::{KeychainFailure, ReviewError};
pub use keys::{KeyId, KeyStore, MemoryKeyStore, Secret, SystemKeyStore};
pub use provider::{Feature, Provider, ProviderConfig, ProviderKind, Usage, make_provider};
