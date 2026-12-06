//! Automatic backups (U3, ADR 0015): the ordinary progress export, written to a folder the
//! user picked when the app starts or exits (Q3) and a backup is due, or on "Back up now". Pruning deletes
//! only files whose names match exactly `katabox-arch-backup-YYYYMMDD-HHMMSS.kbarch.json`
//! (UTC), oldest first, beyond the number to keep; nothing else in the folder is ever touched.
//! The first backup to a folder writes a README that says so. Every `backup.*` setting is
//! Rust-only and stays on this machine (an export carries only allow-listed settings).

use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::{Value, json};

use crate::{App, AppError, AppErrorCode, Result};

pub const FOLDER: &str = "backup.folder";
pub const EVERY_DAYS: &str = "backup.every_days";
pub const KEEP: &str = "backup.keep";
pub const LAST: &str = "backup.last";
pub const ERROR: &str = "backup.error";
pub const README: &str = "README-katabox-arch-backups.txt";
pub const DEFAULT_EVERY_DAYS: u32 = 7;
pub const DEFAULT_KEEP: u32 = 5;
const PREFIX: &str = "katabox-arch-backup-";
const SUFFIX: &str = ".kbarch.json";
const DAY_MS: i64 = 86_400_000;

const README_TEXT: &str = "This folder holds KataBox Arch backups.\r\n\
\r\n\
KataBox Arch writes a file named katabox-arch-backup-YYYYMMDD-HHMMSS.kbarch.json here\r\n\
(the date and time in UTC): the same file as Settings > Data > Export. To restore one,\r\n\
use Settings > Data > Import.\r\n\
\r\n\
KataBox Arch deletes only files whose names match\r\n\
katabox-arch-backup-YYYYMMDD-HHMMSS.kbarch.json exactly, oldest first, beyond the number\r\n\
of backups to keep (Settings > Data). It never deletes or changes anything else in this\r\n\
folder, including this README.\r\n";

/// `YYYYMMDD` for a day number since 1970-01-01 (proleptic Gregorian).
fn ymd(days: i64) -> String {
    // Howard Hinnant's civil_from_days.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}{m:02}{d:02}")
}

/// The file name of a backup taken at `now_ms` (UTC).
pub fn file_name(now_ms: i64) -> String {
    let secs = now_ms.rem_euclid(DAY_MS) / 1000;
    format!(
        "{PREFIX}{}-{:02}{:02}{:02}{SUFFIX}",
        ymd(now_ms.div_euclid(DAY_MS)),
        secs / 3600,
        secs / 60 % 60,
        secs % 60
    )
}

/// Exactly the prefix + 8 digits + `-` + 6 digits + the suffix.
pub fn is_backup_name(name: &str) -> bool {
    let Some(rest) = name
        .strip_prefix(PREFIX)
        .and_then(|r| r.strip_suffix(SUFFIX))
    else {
        return false;
    };
    let b = rest.as_bytes();
    b.len() == 15
        && b[8] == b'-'
        && b[..8].iter().all(u8::is_ascii_digit)
        && b[9..].iter().all(u8::is_ascii_digit)
}

/// The backups to delete so that `keep` remain: the oldest ones (the names sort by time).
pub fn to_prune(names: &[String], keep: u32) -> Vec<String> {
    let mut ours: Vec<&String> = names.iter().filter(|n| is_backup_name(n)).collect();
    ours.sort();
    let extra = ours.len().saturating_sub(keep.max(1) as usize);
    ours.into_iter().take(extra).cloned().collect()
}

/// A backup is due when there was none, or the last one is `every_days` old.
pub fn due(now_ms: i64, last: Option<i64>, every_days: u32) -> bool {
    last.is_none_or(|l| now_ms - l >= i64::from(every_days.max(1)) * DAY_MS)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct BackupStatus {
    /// The chosen folder (None: automatic backups are off).
    pub folder: Option<String>,
    pub every_days: u32,
    pub keep: u32,
    /// UTC ms of the last backup.
    pub last: Option<i64>,
    /// UTC ms when the next one is due (with a folder).
    pub next_due: Option<i64>,
    /// Why the last attempt failed, if it did.
    pub error: Option<String>,
}

fn as_u32(v: Option<Value>, default: u32) -> u32 {
    v.and_then(|v| v.as_u64())
        .and_then(|n| u32::try_from(n).ok())
        .unwrap_or(default)
}

impl App {
    pub async fn backup_status(&self) -> Result<BackupStatus> {
        let u = &self.user;
        let folder = u
            .get_setting(FOLDER)
            .await?
            .and_then(|v| v.as_str().map(str::to_string));
        let every_days = as_u32(u.get_setting(EVERY_DAYS).await?, DEFAULT_EVERY_DAYS).clamp(1, 90);
        let keep = as_u32(u.get_setting(KEEP).await?, DEFAULT_KEEP).clamp(1, 100);
        let last = u.get_setting(LAST).await?.and_then(|v| v.as_i64());
        Ok(BackupStatus {
            next_due: folder
                .as_ref()
                .map(|_| last.map_or(crate::now_ms(), |l| l + i64::from(every_days) * DAY_MS)),
            folder,
            every_days,
            keep,
            last,
            error: u
                .get_setting(ERROR)
                .await?
                .and_then(|v| v.as_str().map(str::to_string)),
        })
    }

    /// The folder, picked by a Rust dialog in the shell; `None` turns backups off.
    pub async fn set_backup_folder(&self, folder: Option<&Path>) -> Result<BackupStatus> {
        let v = match folder {
            Some(f) if f.is_dir() => json!(f.to_string_lossy()),
            Some(_) => return Err(AppError::new(AppErrorCode::BackupFolder, "not a folder")),
            None => Value::Null,
        };
        self.user.set_setting(FOLDER, &v).await?;
        self.user.set_setting(ERROR, &Value::Null).await?;
        self.backup_status().await
    }

    pub async fn set_backup_options(&self, every_days: u32, keep: u32) -> Result<BackupStatus> {
        if !(1..=90).contains(&every_days) || !(1..=100).contains(&keep) {
            return Err(AppError::new(
                AppErrorCode::InvalidInput,
                "every 1-90 days, keep 1-100",
            ));
        }
        self.user
            .set_setting(EVERY_DAYS, &json!(every_days))
            .await?;
        self.user.set_setting(KEEP, &json!(keep)).await?;
        self.backup_status().await
    }

    /// Back up now to the chosen folder; on failure the reason is kept for Settings.
    pub async fn backup_now(&self) -> Result<BackupStatus> {
        let status = self.backup_status().await?;
        let Some(folder) = status.folder.clone() else {
            return Err(AppError::new(
                AppErrorCode::BackupFolder,
                "choose a backup folder first",
            ));
        };
        match self.write_backup(Path::new(&folder), status.keep).await {
            Ok(()) => {
                self.user.set_setting(LAST, &json!(crate::now_ms())).await?;
                self.user.set_setting(ERROR, &Value::Null).await?;
            }
            Err(e) => {
                self.user.set_setting(ERROR, &json!(e.message)).await?;
                return Err(e);
            }
        }
        self.backup_status().await
    }

    /// At start: back up when a folder is set and a backup is due. Never fails (a problem is
    /// kept for Settings → Data). `true` when a backup was written.
    pub async fn backup_if_due(&self) -> bool {
        let Ok(s) = self.backup_status().await else {
            return false;
        };
        s.folder.is_some()
            && due(crate::now_ms(), s.last, s.every_days)
            && self.backup_now().await.is_ok()
    }

    /// Q3: as the app exits, the same rule as at start: only when a folder is set and the
    /// schedule says a backup is due (so a day's many restarts write one backup).
    pub async fn backup_on_exit(&self) -> bool {
        self.backup_if_due().await
    }

    async fn write_backup(&self, folder: &Path, keep: u32) -> Result<()> {
        if !folder.is_dir() {
            return Err(AppError::new(
                AppErrorCode::BackupFolder,
                "the backup folder is missing",
            ));
        }
        let readme = folder.join(README);
        if !readme.exists() {
            std::fs::write(&readme, README_TEXT)?;
        }
        let path: PathBuf = folder.join(file_name(crate::now_ms()));
        self.export_to(&path).await?;
        let names: Vec<String> = std::fs::read_dir(folder)?
            .flatten()
            .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
            .filter_map(|e| e.file_name().into_string().ok())
            .collect();
        for old in to_prune(&names, keep) {
            // Only names that matched exactly; a file that vanished meanwhile is fine.
            let _ = std::fs::remove_file(folder.join(old));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::AppPaths;
    use crate::testutil::temp_dir;

    #[test]
    fn names_are_utc_and_matched_exactly() {
        // 2026-11-22 08:05:09 UTC.
        let ms = 1_795_334_709_000;
        assert_eq!(
            file_name(ms),
            "katabox-arch-backup-20261122-080509.kbarch.json"
        );
        assert_eq!(
            file_name(0),
            "katabox-arch-backup-19700101-000000.kbarch.json"
        );
        // A leap day.
        assert_eq!(&file_name(1_709_164_800_000)[20..28], "20240229");
        assert!(is_backup_name(&file_name(ms)));
        for bad in [
            "katabox-arch-backup-20261122-080509.kbarch.json.tmp",
            "katabox-arch-backup-2026112-080509.kbarch.json",
            "katabox-arch-backup-20261122-08050a.kbarch.json",
            "my-katabox-arch-backup-20261122-080509.kbarch.json",
            "katabox-arch-backup-20261122_080509.kbarch.json",
            "katabox-backup-20261122-080509.kbx.json",
            README,
            "notes.txt",
        ] {
            assert!(!is_backup_name(bad), "{bad}");
        }
    }

    #[test]
    fn pruning_keeps_the_newest_and_never_foreign_files() {
        let names: Vec<String> = [
            "katabox-arch-backup-20261101-000000.kbarch.json",
            "katabox-arch-backup-20261103-000000.kbarch.json",
            "katabox-arch-backup-20261102-000000.kbarch.json",
            "katabox-arch-backup-20261001-000000.kbarch.json.tmp",
            "holiday.jpg",
            README,
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();
        assert_eq!(
            to_prune(&names, 2),
            ["katabox-arch-backup-20261101-000000.kbarch.json"]
        );
        assert!(to_prune(&names, 5).is_empty());
        // Keep is at least one.
        assert_eq!(to_prune(&names, 0).len(), 2);
    }

    #[test]
    fn due_after_every_days() {
        assert!(due(10, None, 7));
        assert!(!due(6 * DAY_MS, Some(0), 7));
        assert!(due(7 * DAY_MS, Some(0), 7));
    }

    #[tokio::test]
    async fn backups_write_prune_and_leave_other_files_alone() {
        let dir = temp_dir("backup-app");
        let app = App::open(AppPaths {
            user_db: dir.join("user.db"),
            dev_data: true,
            content_db: None,
            packs_dir: None,
        })
        .await
        .unwrap();
        assert!(!app.backup_if_due().await, "no folder, no backup");
        assert_eq!(
            app.backup_now().await.unwrap_err().code,
            AppErrorCode::BackupFolder
        );
        let folder = dir.join("backups");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("mine.txt"), "keep me").unwrap();
        for old in ["20200101-000000", "20200102-000000"] {
            std::fs::write(folder.join(format!("{PREFIX}{old}{SUFFIX}")), "{}").unwrap();
        }
        app.set_backup_folder(Some(&folder)).await.unwrap();
        app.set_backup_options(7, 2).await.unwrap();
        assert!(app.backup_if_due().await);
        let mut names: Vec<String> = std::fs::read_dir(&folder)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        assert_eq!(
            names.iter().filter(|n| is_backup_name(n)).count(),
            2,
            "{names:?}"
        );
        assert!(names.contains(&"mine.txt".to_string()) && names.contains(&README.to_string()));
        assert!(!names.contains(&format!("{PREFIX}20200101-000000{SUFFIX}")));
        let s = app.backup_status().await.unwrap();
        assert!(s.last.is_some() && s.error.is_none());
        // Not due again right away, at start or on exit (Q3).
        assert!(!app.backup_if_due().await);
        assert!(!app.backup_on_exit().await);
        let last = s.last.unwrap();
        app.user
            .set_setting(LAST, &json!(last - 7 * DAY_MS))
            .await
            .unwrap();
        assert!(app.backup_on_exit().await, "due again after every_days");
        app.user.set_setting(LAST, &json!(last)).await.unwrap();
        // The backup is an ordinary export: it previews.
        let newest = names.iter().rfind(|n| is_backup_name(n)).unwrap();
        app.import_preview_from(&folder.join(newest)).await.unwrap();
        // A folder that disappeared is reported and kept for Settings.
        std::fs::remove_dir_all(&folder).unwrap();
        assert_eq!(
            app.backup_now().await.unwrap_err().code,
            AppErrorCode::BackupFolder
        );
        assert!(app.backup_status().await.unwrap().error.is_some());
        assert!(app.set_backup_options(0, 5).await.is_err());
    }
}
