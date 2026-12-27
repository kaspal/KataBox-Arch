//! The one error type every command returns: a stable code the UI translates
//! (`errors.<code>`), plus English text for logs and as a fallback.

use ka_store::StoreError;
use serde::{Deserialize, Serialize};

/// Stable, machine-readable error code. Serialized in snake_case: **never rename a
/// variant**, only add new ones.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum AppErrorCode {
    /// No such file or entry.
    NotFound,
    /// A command argument is malformed.
    InvalidInput,
    /// A database error (user.db).
    Store,
    /// Reading or writing a file failed (permissions, disk full, locked).
    Io,
    /// A `.kbarch` file is larger than the cap.
    FileTooLarge,
    /// A `.kbarch` file is not valid JSON, or has unknown or missing fields.
    InvalidFile,
    /// A `.kbarch` file was written by a newer version of the app.
    NewerFileSchema,
    /// The design breaks a rule (wiring, ids, prop ranges, …).
    InvalidDesign,
    /// The UI may not read or write this setting.
    SettingNotAllowed,
    /// The UI asked to open or save a path it was not given by a dialog or Recents.
    PathNotAllowed,
    /// Anything else, including the app failing to start.
    Internal,
    /// A request can't get through the design (no path from a client to a service).
    NoPath,
    /// The bundled problem catalogue (content.db) is missing or unreadable.
    ContentMissing,
    /// A problem pack failed its checks (the message lists why).
    PackRefused,
    /// A pack can't replace the installed one: an older version, or the same version with
    /// different contents.
    PackVersion,
    /// A docker-compose file is larger than the import cap.
    ComposeTooLarge,
    /// A docker-compose file has too many parts, aliases or levels (the caps against
    /// alias bombs).
    ComposeTooComplex,
    /// A docker-compose file has more services than the import cap.
    ComposeTooManyServices,
    /// A docker-compose file uses YAML the import doesn't read (keys that are anchors,
    /// aliases or structures).
    ComposeUnsupported,
    /// A docker-compose file isn't valid YAML or has no services.
    ComposeInvalid,
    /// An export of a hidden test asked for more than Results shows (review A7).
    ExportHiddenRefused,
    /// An export is already being prepared.
    ExportBusy,
    /// M8.5: the "half the cost" challenge opens once the problem is solved (or the problem
    /// has none).
    ChallengeLocked,
    /// 1.1: what a reviewer would ask is answered once the problem is solved.
    ReviewLocked,
    /// N4: a problem's twists open once the problem is solved.
    TwistLocked,
    /// N8: a story chapter opens once the previous chapter is solved.
    ChapterLocked,
    /// A PDF request's token is unknown, used or expired (M7b.3).
    PdfToken,
    /// This system's web view can't print to PDF (an old WebView2, or Linux for now).
    PdfUnsupported,
    /// Printing to PDF failed (the message has the system's error).
    PdfFailed,
    /// Printing to PDF took too long.
    PdfTimeout,
    /// A developer tool (the lesson recorder) was asked for in a release build.
    DevOnly,
    /// The lesson recorder couldn't write or check a lesson (the message says why).
    LessonInvalid,
    /// I5: KataBox isn't installed (nothing handles `katabox://`).
    KataboxMissing,
    /// F8: this system can't open KataBox links yet (only Windows can).
    OpenUnsupported,
    /// U3: the file isn't a KataBox Arch progress export, or a record in it fails its checks.
    ImportInvalid,
    /// U3: a progress file is larger than the import cap.
    ImportTooLarge,
    /// U3: a progress file in a newer format than this version reads.
    ImportNewerFormat,
    /// U3: automatic backups need a folder, and the chosen one is missing.
    BackupFolder,
    /// A9: AI review is off, or its provider is not set up.
    AiNotConfigured,
    /// A9: no API key is stored for the provider.
    AiNoKey,
    /// A9: the provider refused the API key.
    AiBadKey,
    /// A9: the provider is rate limiting; the message is the seconds to wait, when known.
    AiRateLimited,
    /// A9: the provider failed (5xx).
    AiServer,
    /// A9: the provider refused the request (another 4xx: a wrong model name, for example).
    AiBadRequest,
    /// A9: the provider took longer than the timeout.
    AiTimeout,
    /// A9: the user cancelled the request.
    AiCancelled,
    /// A9: the provider can't be reached.
    AiUnreachable,
    /// A9: the local server (Ollama, LM Studio) isn't running.
    AiUnreachableLocal,
    /// A9: the answer didn't pass validation, even after one repair.
    AiInvalidOutput,
    /// A9: a server URL breaks the rule (https, or http to this computer only).
    AiUrlNotAllowed,
    /// A9: the system keychain is missing or refused.
    AiKeychain,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[error("{code:?}: {message}")]
pub struct AppError {
    pub code: AppErrorCode,
    /// English text: for logs, the developer console and as a fallback.
    pub message: String,
}

impl AppError {
    pub fn new(code: AppErrorCode, message: impl Into<String>) -> Self {
        AppError {
            code,
            message: message.into(),
        }
    }
}

impl From<StoreError> for AppError {
    fn from(e: StoreError) -> Self {
        AppError::new(AppErrorCode::Store, e.to_string())
    }
}

impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        let code = match e.kind() {
            std::io::ErrorKind::NotFound => AppErrorCode::NotFound,
            _ => AppErrorCode::Io,
        };
        AppError::new(code, e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_are_stable_snake_case() {
        let e = AppError::new(AppErrorCode::NewerFileSchema, "x");
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            serde_json::json!({"code": "newer_file_schema", "message": "x"})
        );
    }

    #[test]
    fn open_unsupported_has_its_own_code() {
        let e = AppError::new(AppErrorCode::OpenUnsupported, "x");
        assert_eq!(
            serde_json::to_value(&e).unwrap()["code"],
            "open_unsupported"
        );
    }

    #[test]
    fn io_not_found_maps_to_not_found() {
        let e: AppError = std::io::Error::from(std::io::ErrorKind::NotFound).into();
        assert_eq!(e.code, AppErrorCode::NotFound);
        let e: AppError = std::io::Error::from(std::io::ErrorKind::PermissionDenied).into();
        assert_eq!(e.code, AppErrorCode::Io);
    }
}
