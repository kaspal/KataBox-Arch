//! API keys live in the OS keychain, never in user.db, a log, an error or an answer to the UI
//! (ADR 0034). The UI only learns whether a key is stored. `Secret` hides its text from Debug and
//! has no Display or Serialize, so it can't be printed or sent by accident.

use crate::error::{KeychainFailure, ReviewError};
use std::collections::HashMap;
use std::fmt;
use std::sync::Mutex;

/// The keychain service name. Debug builds use their own, so a dev run never reads or replaces
/// the installed app's key (plan D4); so does KataBox Arch Preview (feature `preview`).
pub const KEYRING_SERVICE: &str = if cfg!(feature = "preview") {
    PREVIEW_SERVICE
} else if cfg!(debug_assertions) {
    "dev.katabox.arch-dev"
} else {
    REAL_SERVICE
};
// scripts/preview-build.mjs reads these two and refuses a build where they are equal.
const REAL_SERVICE: &str = "dev.katabox.arch";
const PREVIEW_SERVICE: &str = "dev.katabox.arch.preview";

/// The longest key accepted.
pub const MAX_KEY_LEN: usize = 512;

/// An API key. Only `expose` reads it, and only the HTTP layer and the key stores call that.
#[derive(Clone, PartialEq, Eq)]
pub struct Secret(String);

impl Secret {
    /// Checks and wraps key text: trimmed, 8 to 512 characters, printable ASCII, no spaces inside.
    pub fn new(text: &str) -> Result<Secret, ReviewError> {
        let t = text.trim();
        let ok = (8..=MAX_KEY_LEN).contains(&t.len()) && t.bytes().all(|b| b.is_ascii_graphic());
        if ok {
            Ok(Secret(t.to_string()))
        } else {
            Err(ReviewError::Keychain(KeychainFailure::BadKeyText))
        }
    }

    pub(crate) fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Secret(***)")
    }
}

/// Which key: one for Anthropic, one per OpenAI-compatible host.
#[derive(Clone, PartialEq, Eq, Hash, Debug)]
pub enum KeyId {
    Anthropic,
    OpenAiCompat { host: String },
}

impl KeyId {
    /// The keychain entry name: `anthropic` or `openai-compat:<host>`.
    pub fn entry(&self) -> String {
        match self {
            KeyId::Anthropic => "anthropic".into(),
            KeyId::OpenAiCompat { host } => format!("openai-compat:{}", host.to_ascii_lowercase()),
        }
    }
}

/// Where keys are kept. The app uses the system keychain; tests use `MemoryKeyStore`.
pub trait KeyStore: Send + Sync {
    fn get(&self, id: &KeyId) -> Result<Option<Secret>, ReviewError>;
    fn set(&self, id: &KeyId, key: Secret) -> Result<(), ReviewError>;
    fn delete(&self, id: &KeyId) -> Result<(), ReviewError>;
    fn has(&self, id: &KeyId) -> Result<bool, ReviewError> {
        Ok(self.get(id)?.is_some())
    }
    /// Whether this store can hold keys at all (false where there is no system keychain).
    fn available(&self) -> bool {
        true
    }
}

/// Keys in memory, for tests and for the eval CLI with environment keys.
#[derive(Default)]
pub struct MemoryKeyStore(Mutex<HashMap<String, Secret>>);

impl MemoryKeyStore {
    pub fn new() -> Self {
        Self::default()
    }
}

impl KeyStore for MemoryKeyStore {
    fn get(&self, id: &KeyId) -> Result<Option<Secret>, ReviewError> {
        Ok(self
            .0
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(&id.entry())
            .cloned())
    }
    fn set(&self, id: &KeyId, key: Secret) -> Result<(), ReviewError> {
        self.0
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(id.entry(), key);
        Ok(())
    }
    fn delete(&self, id: &KeyId) -> Result<(), ReviewError> {
        self.0
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&id.entry());
        Ok(())
    }
}

/// The system keychain: Windows Credential Manager. Other platforms have none yet.
#[derive(Default)]
pub struct SystemKeyStore;

impl SystemKeyStore {
    pub fn new() -> Self {
        SystemKeyStore
    }
}

#[cfg(windows)]
mod system {
    use super::*;

    fn entry(id: &KeyId) -> Result<keyring::Entry, ReviewError> {
        keyring::Entry::new(KEYRING_SERVICE, &id.entry())
            .map_err(|_| ReviewError::Keychain(KeychainFailure::Failed))
    }

    impl KeyStore for SystemKeyStore {
        fn get(&self, id: &KeyId) -> Result<Option<Secret>, ReviewError> {
            match entry(id)?.get_password() {
                Ok(text) => Ok(Secret::new(&text).ok()),
                Err(keyring::Error::NoEntry) => Ok(None),
                Err(_) => Err(ReviewError::Keychain(KeychainFailure::Failed)),
            }
        }
        fn set(&self, id: &KeyId, key: Secret) -> Result<(), ReviewError> {
            entry(id)?
                .set_password(key.expose())
                .map_err(|_| ReviewError::Keychain(KeychainFailure::Failed))
        }
        fn delete(&self, id: &KeyId) -> Result<(), ReviewError> {
            match entry(id)?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(_) => Err(ReviewError::Keychain(KeychainFailure::Failed)),
            }
        }
        fn available(&self) -> bool {
            keyring::Entry::store_status().is_ok()
        }
    }
}

#[cfg(not(windows))]
mod system {
    use super::*;

    impl KeyStore for SystemKeyStore {
        fn get(&self, _: &KeyId) -> Result<Option<Secret>, ReviewError> {
            Ok(None)
        }
        fn set(&self, _: &KeyId, _: Secret) -> Result<(), ReviewError> {
            Err(ReviewError::Keychain(KeychainFailure::Unavailable))
        }
        fn delete(&self, _: &KeyId) -> Result<(), ReviewError> {
            Ok(())
        }
        fn available(&self) -> bool {
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn secret_never_prints() {
        let s = Secret::new("sk-ant-TESTKEY-0123456789").unwrap();
        assert_eq!(format!("{s:?}"), "Secret(***)");
        assert!(!format!("{:?}", Some(s.clone())).contains("TESTKEY"));
    }

    #[test]
    fn secret_text_is_checked() {
        assert!(Secret::new("  sk-abcdefgh  ").is_ok());
        assert!(Secret::new("short").is_err());
        assert!(Secret::new("has space inside").is_err());
        assert!(Secret::new(&"k".repeat(MAX_KEY_LEN + 1)).is_err());
        assert!(Secret::new("ключ-ключ-ключ").is_err());
    }

    #[test]
    fn entry_names() {
        assert_eq!(KeyId::Anthropic.entry(), "anthropic");
        assert_eq!(
            KeyId::OpenAiCompat {
                host: "API.OpenAI.com".into()
            }
            .entry(),
            "openai-compat:api.openai.com"
        );
    }

    #[test]
    fn memory_store_round_trip() {
        let m = MemoryKeyStore::new();
        let id = KeyId::Anthropic;
        assert!(!m.has(&id).unwrap());
        m.set(&id, Secret::new("sk-ant-0123456789").unwrap())
            .unwrap();
        assert!(m.has(&id).unwrap());
        m.delete(&id).unwrap();
        assert!(m.get(&id).unwrap().is_none());
    }

    #[test]
    fn dev_builds_use_their_own_service() {
        assert_eq!(
            KEYRING_SERVICE,
            if cfg!(feature = "preview") {
                "dev.katabox.arch.preview"
            } else if cfg!(debug_assertions) {
                "dev.katabox.arch-dev"
            } else {
                "dev.katabox.arch"
            }
        );
    }
}
