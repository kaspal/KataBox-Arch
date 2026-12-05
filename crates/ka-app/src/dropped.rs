//! F4 (ADR 0030): a `.kbarch` file dropped on the window. The window keeps `dragDropEnabled`
//! off (HTML5 drag and drop, which the library uses, needs it off on Windows), so the drop
//! reaches the UI as an HTML5 file: the UI hands over its name and text, never a path. The text
//! is read like a file from disk: size-capped and strictly parsed. The design opens unsaved
//! (Save asks where), because the app never learns where the file came from.

use ka_core::Design;

use crate::kbarch::{self, KBARCH_MAX_BYTES};
use crate::{App, AppError, AppErrorCode, Result};

impl App {
    /// Read a dropped file's text as a design.
    pub fn open_dropped(&self, name: &str, text: &str) -> Result<Design> {
        if !name.to_ascii_lowercase().ends_with(".kbarch") {
            return Err(AppError::new(
                AppErrorCode::InvalidFile,
                "only a .kbarch file opens by dropping",
            ));
        }
        if text.len() as u64 > KBARCH_MAX_BYTES {
            return Err(AppError::new(
                AppErrorCode::FileTooLarge,
                format!("{} bytes", text.len()),
            ));
        }
        kbarch::parse(text.as_bytes(), &self.registry)
    }
}

#[cfg(test)]
mod tests {
    use crate::AppErrorCode;
    use crate::problems::tests::{app, design};

    #[tokio::test]
    async fn a_dropped_kbarch_opens_like_a_file_and_anything_else_is_refused() {
        let app = app().await;
        let bytes = crate::kbarch::to_bytes(&design(), app.registry()).unwrap();
        let text = String::from_utf8(bytes).unwrap();
        let d = app.open_dropped("My design.KBARCH", &text).unwrap();
        assert_eq!(d, design());
        let code = |r: crate::Result<ka_core::Design>| r.unwrap_err().code;
        assert_eq!(
            code(app.open_dropped("notes.txt", &text)),
            AppErrorCode::InvalidFile
        );
        assert_eq!(
            code(app.open_dropped("x.kbarch", "{not json")),
            AppErrorCode::InvalidFile
        );
        let big = " ".repeat(crate::kbarch::KBARCH_MAX_BYTES as usize + 1);
        assert_eq!(
            code(app.open_dropped("x.kbarch", &big)),
            AppErrorCode::FileTooLarge
        );
        // Strict, as from disk: an unknown field is refused.
        let extra = text.replacen('{', "{\"extra\":1,", 1);
        assert!(app.open_dropped("x.kbarch", &extra).is_err());
    }
}
