//! Typed review errors. None of them carries the API key, a request header, a URL's user info or
//! a provider's response body: Display and Debug print only what is in the variant, and every
//! variant holds only our own words, status codes and numbers (ADR 0034, plan §2.2).

use std::fmt;

/// Why the system keychain failed. A closed list, so no OS message (which could echo an entry)
/// reaches an error.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum KeychainFailure {
    /// No system keychain on this platform yet (only Windows has one in this release).
    Unavailable,
    /// The keychain refused or failed the operation.
    Failed,
    /// The key text was rejected before storing (empty, too long or with spaces inside).
    BadKeyText,
}

#[derive(Clone, PartialEq, Eq)]
pub enum ReviewError {
    /// AI review is off: no provider is set up.
    NotConfigured,
    /// The provider needs a key and none is stored.
    NoKey,
    /// 401 or 403: the key was refused.
    BadKey,
    /// 429, with the Retry-After seconds when the provider sent them.
    RateLimited { retry_after_s: Option<u64> },
    /// A 5xx answer.
    Server { status: u16 },
    /// Another 4xx answer (a bad model id, for example).
    BadRequest { status: u16 },
    /// The connect or total timeout passed.
    Timeout,
    /// The user cancelled.
    Cancelled,
    /// The server could not be reached; `local` when the base URL is this computer.
    Unreachable { local: bool },
    /// The answer was not valid output, even after one repair turn. `reason` is the validator's
    /// own wording (field paths), never the model's text.
    InvalidOutput { reason: String },
    /// The base URL breaks the rule: http only for localhost, https everywhere else.
    UrlNotAllowed,
    /// The keychain failed.
    Keychain(KeychainFailure),
}

impl ReviewError {
    /// The stable code the app maps to `AppErrorCode` and the UI to `errors.<code>`.
    pub fn code(&self) -> &'static str {
        match self {
            ReviewError::NotConfigured => "ai_not_configured",
            ReviewError::NoKey => "ai_no_key",
            ReviewError::BadKey => "ai_bad_key",
            ReviewError::RateLimited { .. } => "ai_rate_limited",
            ReviewError::Server { .. } => "ai_server",
            ReviewError::BadRequest { .. } => "ai_bad_request",
            ReviewError::Timeout => "ai_timeout",
            ReviewError::Cancelled => "ai_cancelled",
            ReviewError::Unreachable { local: true } => "ai_unreachable_local",
            ReviewError::Unreachable { local: false } => "ai_unreachable",
            ReviewError::InvalidOutput { .. } => "ai_invalid_output",
            ReviewError::UrlNotAllowed => "ai_url_not_allowed",
            ReviewError::Keychain(_) => "ai_keychain",
        }
    }
}

impl fmt::Display for ReviewError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ReviewError::NotConfigured => f.write_str("AI review is not set up"),
            ReviewError::NoKey => f.write_str("no API key is stored for this provider"),
            ReviewError::BadKey => f.write_str("the provider refused the API key"),
            // Only the number: the UI formats "try again in N s" from it.
            ReviewError::RateLimited {
                retry_after_s: Some(s),
            } => write!(f, "{s}"),
            ReviewError::RateLimited {
                retry_after_s: None,
            } => f.write_str("rate limited"),
            ReviewError::Server { status } => write!(f, "the provider answered {status}"),
            ReviewError::BadRequest { status } => {
                write!(f, "the provider refused the request ({status})")
            }
            ReviewError::Timeout => f.write_str("the provider did not answer in time"),
            ReviewError::Cancelled => f.write_str("cancelled"),
            ReviewError::Unreachable { local: true } => {
                f.write_str("the local server could not be reached")
            }
            ReviewError::Unreachable { local: false } => {
                f.write_str("the provider could not be reached")
            }
            ReviewError::InvalidOutput { reason } => {
                write!(f, "the answer was not valid: {reason}")
            }
            ReviewError::UrlNotAllowed => {
                f.write_str("http is allowed only for localhost; use https")
            }
            ReviewError::Keychain(KeychainFailure::Unavailable) => {
                f.write_str("no system keychain on this platform yet")
            }
            ReviewError::Keychain(KeychainFailure::Failed) => {
                f.write_str("the system keychain failed")
            }
            ReviewError::Keychain(KeychainFailure::BadKeyText) => {
                f.write_str("that does not look like an API key")
            }
        }
    }
}

// Debug is Display behind the code: no derived Debug, so a future field can't leak by accident.
impl fmt::Debug for ReviewError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "ReviewError({}: {self})", self.code())
    }
}

impl std::error::Error for ReviewError {}

/// Cuts a validator snippet to a safe length on a char boundary, without control characters.
pub(crate) fn snippet(s: &str) -> String {
    let clean: String = s.chars().filter(|c| !c.is_control()).take(80).collect();
    if s.chars().count() > 80 {
        format!("{clean}…")
    } else {
        clean
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_are_stable_and_distinct() {
        let all = [
            ReviewError::NotConfigured,
            ReviewError::NoKey,
            ReviewError::BadKey,
            ReviewError::RateLimited {
                retry_after_s: Some(3),
            },
            ReviewError::Server { status: 500 },
            ReviewError::BadRequest { status: 404 },
            ReviewError::Timeout,
            ReviewError::Cancelled,
            ReviewError::Unreachable { local: true },
            ReviewError::Unreachable { local: false },
            ReviewError::InvalidOutput {
                reason: "issues[0].nodes".into(),
            },
            ReviewError::UrlNotAllowed,
            ReviewError::Keychain(KeychainFailure::Failed),
        ];
        let mut codes: Vec<_> = all.iter().map(|e| e.code()).collect();
        codes.sort();
        codes.dedup();
        assert_eq!(codes.len(), all.len());
        assert!(all.iter().all(|e| e.code().starts_with("ai_")));
    }

    #[test]
    fn rate_limit_message_is_just_the_seconds() {
        assert_eq!(
            ReviewError::RateLimited {
                retry_after_s: Some(12)
            }
            .to_string(),
            "12"
        );
    }

    #[test]
    fn snippet_caps_and_strips() {
        assert_eq!(snippet("a\nb"), "ab");
        assert_eq!(snippet(&"x".repeat(100)).chars().count(), 81);
    }
}
