//! Up-migration checks on a real-shaped database (the KataBox pattern). Every new
//! migration adds one entry to `seeds` (if it adds tables worth seeding) and is covered by
//! `every_version_upgrades_without_losing_rows`: a database at each older version, full
//! of realistic rows, is upgraded and every table that existed before keeps its rows,
//! byte for byte, in the columns it had.

use std::collections::BTreeMap;
use std::path::Path;

use sqlx::Row;

use crate::testutil::temp_dir;
use crate::user::{MIGRATIONS, UserDb};

/// Rows written for each schema version (applied in order up to the DB's version).
/// Times are fixed so fingerprints are stable.
fn seeds(version: i64) -> Vec<String> {
    match version {
        1 => vec![
            "INSERT INTO settings VALUES ('theme', '\"dark\"', 1700000000000),
                 ('ui_lang', '\"es\"', 1700000000001),
                 ('sandbox.layout', '{\"main\":[20,60,20]}', 1700000000002),
                 ('window.bounds', '{\"x\":10,\"y\":20,\"width\":1280,\"height\":800,\"scale\":1.5,\"maximized\":false}', 1700000000003)"
                .into(),
            "INSERT INTO recent_files VALUES
                 ('C:\\Users\\me\\Diseños\\acortador.kbarch', 'Acortador de URLs ñ', 1700000001000),
                 ('/home/me/designs/feed.kbarch', 'News feed 🎯', 1700000002000)"
                .into(),
        ],
        2 => vec![
            "INSERT INTO submissions (problem_id, created_at, design, verdict, score, correctness,
                 cost_score, latency_score, cost_usd, p95_ms, results) VALUES
                 ('url-shortener', 1700000003000, '{\"nodes\":[]}', 'slo_breach', 52, 52, 0, 0,
                  1850.5, 96.25, '{\"tests\":[{\"id\":\"viral\"}]}'),
                 ('url-shortener', 1700000004000, '{\"nodes\":[1]}', 'accepted', 91, 70, 14, 7,
                  1320.0, 41.5, '{\"tests\":[]}')"
                .into(),
            "INSERT INTO problem_status VALUES
                 ('url-shortener', 'solved', 91, 2, 1700000004000, 1700000004000),
                 ('pastebin', 'attempted', 30, NULL, NULL, 1700000005000)"
                .into(),
            "INSERT INTO problem_drafts VALUES ('pastebin', '{\"nodes\":[\"ñ\"]}', 1700000006000)".into(),
            "INSERT INTO hint_unlocks VALUES ('pastebin', 1, 1700000007000), ('pastebin', 2, 1700000008000)".into(),
            "INSERT INTO runs VALUES ('pastebin', 1700000009000), ('pastebin', 1700000010000)".into(),
            "INSERT INTO activity_days VALUES ('2026-11-20'), ('2026-11-21')".into(),
        ],
        3 => vec![
            "INSERT INTO reads VALUES ('guide', 'cache', 1700000011000), ('guide', 'lb', 1700000012000)".into(),
        ],
        5 => vec![
            "INSERT INTO quiz_attempts VALUES ('guide:cache:1', 0, '2026-11-20', 1700000015000),
                 ('guide:cache:1', 1, '2026-11-21', 1700000016000)"
                .into(),
            "INSERT INTO review_cards VALUES ('guide:cache:1', 1, 0, '2026-11-24', '2026-11-21')".into(),
        ],
        4 => vec![
            "INSERT INTO estimates VALUES ('url-shortener', 'redirect-qps', 12000.5, 1, 1700000013000),
                 ('pastebin', 'storage-year', 0.25, 0, 1700000014000)"
                .into(),
        ],
        6 => vec![
            "INSERT INTO packs VALUES ('drills', 'Drills ñ', 'Ana', '1.0.0', 'CC-BY-SA-4.0', 'ab12', 1700000017000, NULL),
                 ('old', 'Old pack', 'Bo', '0.9.0', 'MIT', 'cd34', 1700000018000, 1700000019000)"
                .into(),
        ],
        7 => vec![
            "INSERT INTO challenge_results VALUES ('url-shortener', 612.5, 1700000020000, 3),
                 ('pastebin', NULL, NULL, 1)"
                .into(),
        ],
        9 => vec![
            "INSERT INTO class_assignments VALUES ('caching-1', 'student', '{\"title\":\"Cachés ñ\"}', 1700000021000),
                 ('caching-1', 'teacher', '{\"title\":\"Cachés ñ\"}', 1700000022000)"
                .into(),
            "INSERT INTO class_handins VALUES ('caching-1', 'Ana Pérez', '{}', '[]', 1, 1700000023000, 1700000024000)".into(),
        ],
        10 => vec![
            "INSERT INTO gameday_results (drill_id, seed, actions, points, notice_s, mitigate_s, error_share, cost_month, finished_at)
                 VALUES ('bad-deploy', 2, '[{\"at_s\":44.0,\"mitigation\":\"rollback\"}]', 94, 3.0, 8.0, 0.03, 705.0, 1700000025000),
                        ('bad-deploy', 3, '[]', 10, NULL, NULL, 0.29, 700.0, 1700000026000)"
                .into(),
        ],
        11 => vec![
            "INSERT INTO daily_days VALUES ('2026-12-04', 'url-shortener', 'pastebin~burst', 'chat/qps', 1700000027000, 2710),
                 ('2026-12-05', 'pastebin', NULL, NULL, 1700000028000, NULL)"
                .into(),
        ],
        12 => vec![
            "INSERT INTO ai_responses (id, cache_key, feature, provider, model, prompt_version, problem_id, design_hash, run_ref, lang, output, input_tokens, output_tokens, created_at)
                 VALUES (1, 'k1', 'review', 'anthropic', 'claude-sonnet-5-5', 1, 'url-shortener', 'h1', 'sub:1', 'pt-BR', '{\"summary\":\"Ótimo — café ☕\"}', 1200, 340, 1700000029000),
                        (2, 'k2', 'explain', 'openai-compat', 'llama3', 1, NULL, 'h2', NULL, 'es', '{\"overview\":\"Diseño\"}', 0, 0, 1700000030000)"
                .into(),
            "INSERT INTO ai_threads VALUES (1, 1, 0, 1700000031000)".into(),
            "INSERT INTO ai_thread_turns VALUES (1, 1, 'user', '¿Por qué una sola base?', 1700000031000), (1, 2, 'ai', '{\"answer\":\"Custo\"}', 1700000032000)".into(),
            "INSERT INTO ai_interviews (id, problem_id, provider, model, lang, started_at, ended_at, paused_ms, pauses, phase, submission_id, debrief, input_tokens, output_tokens)
                 VALUES (1, 'pastebin', 'anthropic', 'claude-haiku-5-5', 'en', 1700000033000, 1700002733000, 60000, '[[1700000100000,1700000160000]]', 'wrap_up', 1, '{\"phases\":[]}', 9000, 2100)"
                .into(),
            "INSERT INTO ai_interview_turns VALUES (1, 1, 'ai', 'requirements', '{\"say\":\"Hi\"}', '[]', NULL, NULL, 1700000033000), (1, 2, 'user', 'requirements', 'Readers 10:1 — ✓', '[]', 'h3', NULL, 1700000034000)".into(),
            "INSERT INTO ai_usage VALUES ('anthropic', 'claude-sonnet-5-5', 3, 4100, 900)".into(),
        ],
        13 => vec![
            "INSERT INTO learning VALUES ('lesson', 'caching', 4, 7, 1700000035000, 2, 1700000036000),
                 ('task', 'cache-stampede', 0, 0, NULL, NULL, 1700000037000),
                 ('blueprint', 'link-shortener', 2, 3, NULL, NULL, 1700000038000)"
                .into(),
        ],
        14 => vec![
            "INSERT INTO review_answers VALUES ('url-shortener', 'ab12', 'off:lb', 'risk', 1700000039000),
                 ('url-shortener', '', 'ask:same-code', 'read', 1700000040000)"
                .into(),
        ],
        15 => vec![
            "INSERT INTO strict_results VALUES ('url-shortener', 1700000041000, 4), ('pastebin', NULL, 1)".into(),
        ],
        _ => vec![],
    }
}

/// A user.db at `version` (a prefix of [`MIGRATIONS`]) with realistic rows in every
/// table that exists at that version.
pub(crate) async fn real_shaped_db(path: &Path, version: usize) {
    let db = UserDb::open_with(path, &MIGRATIONS[..version])
        .await
        .unwrap();
    for v in 1..=version as i64 {
        for sql in seeds(v) {
            sqlx::raw_sql(&sql)
                .execute(&db.pool)
                .await
                .unwrap_or_else(|e| panic!("seed v{v}: {e}\n{sql}"));
        }
    }
    db.close().await;
}

/// Table name -> (its columns, row count, a fingerprint of every row in those columns).
type Fingerprints = BTreeMap<String, (Vec<String>, i64, String)>;

async fn fingerprints(db: &UserDb, only: Option<&Fingerprints>) -> Fingerprints {
    let tables: Vec<String> = sqlx::query_scalar(
        "SELECT name FROM sqlite_master WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .fetch_all(&db.pool)
    .await
    .unwrap();
    let mut out = Fingerprints::new();
    for t in tables {
        let cols: Vec<String> = match only {
            Some(before) => match before.get(&t) {
                Some((cols, _, _)) => cols.clone(),
                None => continue,
            },
            None => sqlx::query(&format!("PRAGMA table_info({t})"))
                .fetch_all(&db.pool)
                .await
                .unwrap()
                .iter()
                .map(|r| r.get::<String, _>("name"))
                .collect(),
        };
        let quoted = cols
            .iter()
            .map(|c| format!("quote({c})"))
            .collect::<Vec<_>>()
            .join(" || '|' || ");
        let order = cols.join(", ");
        let rows: Vec<String> =
            sqlx::query_scalar(&format!("SELECT {quoted} FROM {t} ORDER BY {order}"))
                .fetch_all(&db.pool)
                .await
                .unwrap();
        out.insert(t, (cols, rows.len() as i64, rows.join("\n")));
    }
    out
}

/// Seed a DB at `from`, upgrade it to the latest version and check that every old
/// table kept every row (in its old columns) and that a backup was written.
pub(crate) async fn assert_upgrade_keeps(name: &str, from: usize) {
    let dir = temp_dir(name);
    let path = dir.join("user.db");
    real_shaped_db(&path, from).await;
    let old = UserDb::open_with(&path, &MIGRATIONS[..from]).await.unwrap();
    let before = fingerprints(&old, None).await;
    old.close().await;
    assert!(before.values().any(|(_, n, _)| *n > 0), "seeded rows");

    let db = UserDb::open(&path).await.unwrap();
    assert_eq!(db.schema_version().await.unwrap(), MIGRATIONS.len() as i64);
    if from < MIGRATIONS.len() {
        let bak = db.backup_path().expect("backup before migrating");
        assert!(bak.exists());
    }
    let after = fingerprints(&db, Some(&before)).await;
    db.close().await;
    for (t, (_, n, rows)) in &before {
        let (_, n2, rows2) = after.get(t).unwrap_or_else(|| panic!("table {t} dropped"));
        assert_eq!(n, n2, "row count of {t} from v{from}");
        assert_eq!(rows, rows2, "rows of {t} from v{from}");
    }
}

#[tokio::test]
async fn every_version_upgrades_without_losing_rows() {
    for from in 1..=MIGRATIONS.len() {
        assert_upgrade_keeps(&format!("upgrade-v{from}"), from).await;
    }
}

#[tokio::test]
async fn the_latest_schema_takes_every_seed() {
    // Seeds written for older versions still insert at the latest one (new columns
    // must be nullable or defaulted, as the migration rules require).
    let dir = temp_dir("seed-latest");
    real_shaped_db(&dir.join("user.db"), MIGRATIONS.len()).await;
}

#[tokio::test]
async fn migration_8_fills_run_summaries_from_the_stored_judgement() {
    // N1: a v7 database's submissions gain p99 and error rate from their results JSON.
    let path = temp_dir("m8-summaries").join("user.db");
    let db = UserDb::open_with(&path, &MIGRATIONS[..7]).await.unwrap();
    sqlx::query(
        "INSERT INTO submissions (problem_id, created_at, design, verdict, score, correctness,
             cost_score, latency_score, cost_usd, p95_ms, results) VALUES
             ('pastebin', 1700000030000, '{}', 'accepted', 90, 70, 12, 8, 410.0, 33.5,
              '{\"tests\":[{\"id\":\"normal\",\"p99_ms\":71.25,\"error_rate\":0.0004}]}'),
             ('pastebin', 1700000031000, '{}', 'slo_breach', 40, 40, 0, 0, 380.0, 90.0, 'not json')",
    )
    .execute(&db.pool)
    .await
    .unwrap();
    db.close().await;
    let db = UserDb::open_with(&path, MIGRATIONS).await.unwrap();
    let subs = db.submissions("pastebin").await.unwrap();
    assert_eq!(subs.len(), 2);
    let ok = subs.iter().find(|s| s.verdict == "accepted").unwrap();
    assert_eq!(ok.p99_ms, Some(71.25));
    assert_eq!(ok.error_rate, Some(0.0004));
    let bad = subs.iter().find(|s| s.verdict == "slo_breach").unwrap();
    assert_eq!((bad.p99_ms, bad.error_rate), (None, None));
}

/// A9 (0.7.0): a user.db as 0.6.0 leaves it (v11, every table seeded) upgrades to v12 with
/// every row kept, a backup taken first, and empty AI tables. The repo keeps no binary 0.6.0
/// file, so this is the real-shaped v11 database (plan D8).
#[tokio::test]
async fn upgrade_from_0_6_0_keeps_everything_and_adds_empty_ai_tables() {
    const V_0_6_0: usize = 11;
    assert_upgrade_keeps("upgrade-0.6.0", V_0_6_0).await;
    let dir = temp_dir("upgrade-0.6.0-ai");
    let path = dir.join("user.db");
    real_shaped_db(&path, V_0_6_0).await;
    let db = UserDb::open(&path).await.unwrap();
    assert_eq!(db.schema_version().await.unwrap(), MIGRATIONS.len() as i64);
    let name = path.file_name().unwrap().to_string_lossy().to_string();
    let backups = std::fs::read_dir(&dir)
        .unwrap()
        .filter_map(|e| e.ok())
        .filter(|e| {
            e.file_name()
                .to_string_lossy()
                .starts_with(&format!("{name}.bak-v11-"))
        })
        .count();
    assert_eq!(backups, 1, "one backup of the v11 file");
    for t in [
        "ai_responses",
        "ai_threads",
        "ai_thread_turns",
        "ai_interviews",
        "ai_interview_turns",
        "ai_usage",
    ] {
        let n: i64 = sqlx::query_scalar(&format!("SELECT COUNT(*) FROM {t}"))
            .fetch_one(&db.pool)
            .await
            .unwrap();
        assert_eq!(n, 0, "{t}");
    }
    assert!(db.ai_interviews().await.unwrap().is_empty());
    db.close().await;
}

/// The lessons (1.0.0): a user.db as 0.7.0 leaves it (v12, every table seeded, AI history too)
/// upgrades with every row kept, a backup taken first, and nothing marked as read.
#[tokio::test]
async fn upgrade_from_0_7_0_keeps_everything_and_starts_with_no_lessons() {
    const V_0_7_0: usize = 12;
    assert_upgrade_keeps("upgrade-0.7.0", V_0_7_0).await;
    let dir = temp_dir("upgrade-0.7.0-learning");
    let path = dir.join("user.db");
    real_shaped_db(&path, V_0_7_0).await;
    let db = UserDb::open(&path).await.unwrap();
    assert_eq!(db.schema_version().await.unwrap(), MIGRATIONS.len() as i64);
    assert!(db.backup_path().is_some_and(|b| b.exists()));
    assert!(db.learning().await.unwrap().is_empty());
    assert_eq!(db.ai_interviews().await.unwrap().len(), 1);
    db.close().await;
}

/// 1.1: a user.db as 1.0 leaves it (v13) upgrades with every row kept and no question answered.
#[tokio::test]
async fn upgrade_from_1_0_keeps_everything_and_has_no_answers() {
    const V_1_0: usize = 13;
    assert_upgrade_keeps("upgrade-1.0", V_1_0).await;
    let path = temp_dir("upgrade-1.0-answers").join("user.db");
    real_shaped_db(&path, V_1_0).await;
    let db = UserDb::open(&path).await.unwrap();
    assert!(db.backup_path().is_some_and(|b| b.exists()));
    assert_eq!(db.learning().await.unwrap().len(), 3);
    assert!(
        db.review_answers("url-shortener", "ab12")
            .await
            .unwrap()
            .is_empty()
    );
    db.close().await;
}
