//! Which settings the UI may read and write. Anything else is refused, so the webview
//! can't fill user.db with arbitrary keys or overwrite what only Rust writes
//! (`window.bounds`).

/// Keys the UI may get and set.
pub const UI_SETTINGS: &[&str] = &[
    "theme",
    "ui_lang",
    "ui.contrast",
    "ui.motion",
    "sandbox.layout",
    "canvas.snap",
    // Home offered the first-run tour (shown once; M3.3).
    "tour.offered",
    // The learning path the user follows (M5.4): Home's "Recommended next" comes from it.
    "paths.active",
    // M6.4: pack problems may appear in Home's "Recommended next" (off by default).
    "packs.recommend",
    // A4 (Settings, screen 20): which view a design opens in, connection labels, load on
    // cards, packet density, and the Sandbox's default traffic.
    "canvas.view",
    "canvas.labels",
    "canvas.load",
    "canvas.packets",
    // The quiet check while editing (ADR 0039; on by default).
    "canvas.quiet",
    "sandbox.preset",
    // A8.5: the Sandbox run length (60, 120 or 300 s).
    "sandbox.duration",
    // L0: the lesson recorder on the Sandbox and problem pages (a developer setting, off by
    // default; only debug builds show it).
    "dev.lessonRecorder",
];

/// The largest JSON value the UI may store, in bytes.
pub const MAX_SETTING_BYTES: usize = 16 * 1024;

pub fn ui_may_access(key: &str) -> bool {
    UI_SETTINGS.contains(&key)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_bounds_is_rust_only() {
        assert!(!ui_may_access(crate::window::WINDOW_BOUNDS_KEY));
        assert!(ui_may_access("theme"));
        assert!(ui_may_access("tour.offered"));
        assert!(!ui_may_access("theme2"));
        assert!(!ui_may_access(""));
    }
}
