//! I5: open a `katabox://` URL with the system's handler for the scheme (KataBox registers
//! it when installed; docs/katabox-crosslinks-proposal.md, option A). The URL is built in Rust
//! from the content's snapshot of KataBox ids (`KataboxLink::url`), never from UI text.
//!
//! Maintainer sign-off: I5 `opener` `unsafe` (ShellExecuteW) approved by @kaspal on 2026-11-29.

use ka_app::{AppError, AppErrorCode};

#[cfg(windows)]
pub fn open_url(url: &str) -> Result<(), AppError> {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, w};
    // SE_ERR_NOASSOC (31): no app registered for the scheme; 2/3: not found.
    // SAFETY: every argument is a valid, NUL-terminated wide string that outlives the call (the
    // HSTRING lives to the end of this function, `w!` is static); no window handle is passed.
    // ShellExecuteW only reads them and returns an HINSTANCE-sized status code.
    let r = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(url),
            None,
            None,
            SW_SHOWNORMAL,
        )
    };
    match r.0 as isize {
        n if n > 32 => Ok(()),
        2 | 3 | 31 => Err(AppError::new(
            AppErrorCode::KataboxMissing,
            "no app handles katabox://",
        )),
        n => Err(AppError::new(
            AppErrorCode::Internal,
            format!("ShellExecuteW failed ({n})"),
        )),
    }
}

#[cfg(not(windows))]
pub fn open_url(_url: &str) -> Result<(), AppError> {
    Err(AppError::new(
        AppErrorCode::OpenUnsupported,
        "opening KataBox isn't supported on this system yet",
    ))
}
