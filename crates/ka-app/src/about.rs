//! Settings → About (U3): the version, what content ships, where the data lives, the bundled
//! third-party notices, and a diagnostics text the user can read before copying it (versions
//! and counts only: no paths, designs or personal data).

use std::path::Path;

use serde::Serialize;

use crate::{App, AppError, AppErrorCode, Result};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AboutInfo {
    pub version: String,
    pub dev_data: bool,
    /// Built-in problems (installed packs not counted).
    pub problems: u32,
    pub lessons: u32,
    pub replays: u32,
    /// The folder that holds user.db and installed packs.
    pub data_folder: String,
}

/// The largest notices file the app reads.
const NOTICES_MAX: u64 = 8 * 1024 * 1024;
/// The first line of the development placeholder (apps/desktop/src-tauri/build.rs).
const NOTICES_PLACEHOLDER: &str = "KATABOX_ARCH_NOTICES_PLACEHOLDER";

/// The bundled THIRD_PARTY_NOTICES.txt, or `None` where there is none (development builds).
pub fn third_party_notices(path: &Path) -> Result<Option<String>> {
    match std::fs::metadata(path) {
        Err(_) => Ok(None),
        Ok(m) if m.len() > NOTICES_MAX => Err(AppError::new(AppErrorCode::FileTooLarge, "notices")),
        Ok(_) => {
            let text = std::fs::read_to_string(path)?;
            // `pnpm notices` hasn't run (build.rs wrote its placeholder): nothing to show.
            Ok((!text.trim().is_empty() && !text.starts_with(NOTICES_PLACEHOLDER)).then_some(text))
        }
    }
}

impl App {
    async fn content_counts(&self) -> (u32, u32, u32) {
        let n = |v: usize| u32::try_from(v).unwrap_or(u32::MAX);
        let problems = self
            .list_problems()
            .await
            .map(|p| n(p.iter().filter(|p| p.pack.is_none()).count()))
            .unwrap_or(0);
        let lessons = self.list_samples().await.map(|s| n(s.len())).unwrap_or(0);
        let replays = self.list_outages().await.map(|s| n(s.len())).unwrap_or(0);
        (problems, lessons, replays)
    }

    pub async fn about(&self) -> Result<AboutInfo> {
        let (problems, lessons, replays) = self.content_counts().await;
        Ok(AboutInfo {
            version: self.info.version.clone(),
            dev_data: self.info.dev_data,
            problems,
            lessons,
            replays,
            data_folder: self.data_dir.to_string_lossy().into_owned(),
        })
    }

    /// What Copy diagnostics copies (the UI adds its own lines: language, theme, web view).
    pub async fn diagnostics(&self) -> Result<String> {
        let (problems, lessons, replays) = self.content_counts().await;
        let schema = self.user.schema_version().await?;
        let packs = self.list_packs().await.map(|p| p.len()).unwrap_or(0);
        let backups = self
            .backup_status()
            .await
            .map(|b| b.folder.is_some())
            .unwrap_or(false);
        Ok(format!(
            "KataBox Arch {version}{dev}\n\
             OS: {os} {arch}\n\
             user.db schema: {schema}\n\
             Content: {problems} problems, {lessons} lessons, {replays} replays\n\
             Content database: {content}\n\
             Packs installed: {packs}\n\
             Automatic backups: {backups}\n",
            version = self.info.version,
            dev = if self.info.dev_data {
                " (development build)"
            } else {
                ""
            },
            os = std::env::consts::OS,
            arch = std::env::consts::ARCH,
            content = if self.content.is_some() {
                "found"
            } else {
                "missing"
            },
            backups = if backups { "on" } else { "off" },
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;

    #[tokio::test]
    async fn about_and_diagnostics_hold_no_paths() {
        let dir = temp_dir("about");
        let app = App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: None,
            packs_dir: None,
        })
        .await
        .unwrap();
        let a = app.about().await.unwrap();
        assert_eq!((a.problems, a.lessons, a.replays), (0, 0, 0));
        assert_eq!(Path::new(&a.data_folder), dir.as_path());
        let d = app.diagnostics().await.unwrap();
        assert!(
            d.starts_with("KataBox Arch ") && d.contains("Content database: missing"),
            "{d}"
        );
        assert!(
            !d.contains(&*dir.to_string_lossy()),
            "no paths in diagnostics"
        );
    }

    #[test]
    fn notices_missing_or_placeholder_read_as_none() {
        let dir = temp_dir("notices");
        assert_eq!(third_party_notices(&dir.join("nope.txt")).unwrap(), None);
        let p = dir.join("THIRD_PARTY_NOTICES.txt");
        std::fs::write(
            &p,
            "KATABOX_ARCH_NOTICES_PLACEHOLDER
Run `pnpm notices`.
",
        )
        .unwrap();
        assert_eq!(third_party_notices(&p).unwrap(), None);
        std::fs::write(&p, "serde: MIT OR Apache-2.0").unwrap();
        assert_eq!(
            third_party_notices(&p).unwrap().as_deref(),
            Some("serde: MIT OR Apache-2.0")
        );
    }
}
