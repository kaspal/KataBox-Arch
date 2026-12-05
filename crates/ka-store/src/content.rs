//! `content.db`: the read-only catalogue the app ships (problems; Guide, patterns, samples,
//! concept cards, decision guides and the glossary from M3; the practice content from M5).
//! `ka-pack build` writes it from `content/`; the app only reads it. The schema version is
//! recorded in `PRAGMA user_version`; any other version is refused. Structured parts are
//! JSON strings, so this crate doesn't depend on the content types (`ka-core::problem`).
//!
//! - **Schema 2 (M5.1):** a generic `docs (kind, id, json)` table for the practice content
//!   (`numbers`, then estimation drills, flaw drills, learning paths, cross-links), so each
//!   new content type adds rows, not a schema.
//! - **Schema 3 (M8):** problems gain `track` (`core`, `ai`, `de`) and `challenge_ratio` (the
//!   "same SLO, half the cost" budget as a share of `ref_cost`; NULL = no challenge). Outage
//!   replays are `docs` rows of kind `outage`.
//! - **Schema 4 (0.6.0, ADR 0026):** problems gain Brazilian Portuguese twins (`title_pt`,
//!   `teaches_pt`, `statement_pt`, `hints_pt`, `editorial_pt`; empty = show the English).
//!   Schema 3 files (problem packs installed by 0.5 and earlier) still open: their rows read
//!   with empty twins.

use std::path::Path;

use serde::{Deserialize, Serialize};
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePool, SqlitePoolOptions};
use sqlx::{Connection, Row, SqliteConnection};

use crate::{Result, StoreError};

pub const CONTENT_SCHEMA: i64 = 4;
/// The oldest schema `ContentDb::open` still reads (packs installed by an older app).
pub const CONTENT_SCHEMA_MIN: i64 = 3;

const SCHEMA_SQL: &str = r#"
CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE problems (
  id           TEXT PRIMARY KEY,
  number       INTEGER NOT NULL,
  "set"        INTEGER NOT NULL,
  difficulty   TEXT NOT NULL,
  title_en     TEXT NOT NULL,
  title_es     TEXT NOT NULL,
  teaches_en   TEXT NOT NULL,
  teaches_es   TEXT NOT NULL,
  tags         TEXT NOT NULL,
  nfr          TEXT NOT NULL,
  def          TEXT NOT NULL,
  statement_en TEXT NOT NULL,
  statement_es TEXT NOT NULL,
  hints_en     TEXT NOT NULL,
  hints_es     TEXT NOT NULL,
  editorial_en TEXT NOT NULL,
  editorial_es TEXT NOT NULL,
  reference    TEXT NOT NULL,
  ref_cost     REAL NOT NULL,
  ref_p95_ms   REAL NOT NULL,
  track        TEXT NOT NULL DEFAULT 'core',
  challenge_ratio REAL,
  title_pt     TEXT NOT NULL DEFAULT '',
  teaches_pt   TEXT NOT NULL DEFAULT '',
  statement_pt TEXT NOT NULL DEFAULT '',
  hints_pt     TEXT NOT NULL DEFAULT '[]',
  editorial_pt TEXT NOT NULL DEFAULT ''
);
CREATE TABLE guide (
  kind  TEXT PRIMARY KEY,
  entry TEXT NOT NULL,
  md_en TEXT NOT NULL,
  md_es TEXT NOT NULL
);
CREATE TABLE patterns (
  id       TEXT PRIMARY KEY,
  entry    TEXT NOT NULL,
  md_en    TEXT NOT NULL,
  md_es    TEXT NOT NULL,
  template TEXT NOT NULL
);
CREATE TABLE samples (
  id        TEXT PRIMARY KEY,
  number    INTEGER NOT NULL,
  def       TEXT NOT NULL,
  snapshots TEXT NOT NULL
);
CREATE TABLE concepts (
  kind TEXT PRIMARY KEY,
  def  TEXT NOT NULL
);
CREATE TABLE decide (
  id  TEXT PRIMARY KEY,
  def TEXT NOT NULL
);
CREATE TABLE glossary (
  id    TEXT PRIMARY KEY,
  entry TEXT NOT NULL
);
CREATE TABLE docs (
  kind TEXT NOT NULL,
  id   TEXT NOT NULL,
  json TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
"#;

/// One problem as stored. `def` is the full `ProblemDef` as JSON (read in Rust only: hidden
/// tests never reach the UI from here); `nfr` and `tags` are JSON too.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProblemRow {
    pub id: String,
    pub number: i64,
    pub set: i64,
    pub difficulty: String,
    pub title_en: String,
    pub title_es: String,
    pub teaches_en: String,
    pub teaches_es: String,
    pub tags: Vec<String>,
    pub nfr: String,
    pub def: String,
    pub statement_en: String,
    pub statement_es: String,
    /// Three tiers each.
    pub hints_en: Vec<String>,
    pub hints_es: Vec<String>,
    pub editorial_en: String,
    pub editorial_es: String,
    /// The reference design (`.kbarch` JSON).
    pub reference: String,
    /// The reference design's monthly cost on the problem's first test (for the cost score).
    pub ref_cost: f64,
    /// The reference's p95 on the first test (ms), for the cost vs speed chart.
    pub ref_p95_ms: f64,
    /// `core` (Sets 1–3), `ai` or `de` (schema 3).
    pub track: String,
    /// The half-cost challenge's budget as a share of `ref_cost`; None = no challenge.
    pub challenge_ratio: Option<f64>,
    /// Schema 4 (ADR 0026): the Portuguese twins; empty where there is none.
    #[serde(default)]
    pub title_pt: String,
    #[serde(default)]
    pub teaches_pt: String,
    #[serde(default)]
    pub statement_pt: String,
    #[serde(default)]
    pub hints_pt: Vec<String>,
    #[serde(default)]
    pub editorial_pt: String,
}

/// One sample (a walkthrough story). `def` is the `SampleDef` as JSON; `snapshots` maps each
/// snapshot's file name to its `.kbarch` JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SampleRow {
    pub id: String,
    pub number: i64,
    pub def: String,
    pub snapshots: std::collections::BTreeMap<String, String>,
}

/// One Component Guide entry: `entry` is the `GuideEntry` as JSON; the prose ("What it
/// does") in both languages.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GuideRow {
    pub kind: String,
    pub entry: String,
    pub md_en: String,
    pub md_es: String,
}

/// A decision guide (`id`) or a glossary term (`id`) as JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct JsonRow {
    pub id: String,
    pub json: String,
}

/// One practice document (schema 2): its kind (`numbers`, `estimation`, `flaw`, `path`,
/// `crosslinks`), id and JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DocRow {
    pub kind: String,
    pub id: String,
    pub json: String,
}

/// A pattern: the entry as JSON, the prose, and the template as `.kbarch` JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PatternRow {
    pub id: String,
    pub entry: String,
    pub md_en: String,
    pub md_es: String,
    pub template: String,
}

/// A concept card: `def` is its `SampleRow` (definition and snapshots) as JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ConceptRow {
    pub kind: String,
    pub def: String,
}

/// Everything `ka-pack build` writes.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ContentData {
    pub meta: Vec<(String, String)>,
    pub problems: Vec<ProblemRow>,
    pub samples: Vec<SampleRow>,
    pub guide: Vec<GuideRow>,
    pub concepts: Vec<ConceptRow>,
    pub patterns: Vec<PatternRow>,
    pub decide: Vec<JsonRow>,
    pub glossary: Vec<JsonRow>,
    pub docs: Vec<DocRow>,
}

/// Write a fresh `content.db` at `path` (replacing any file there).
pub async fn write_content(path: &Path, data: &ContentData) -> Result<()> {
    if path.exists() {
        std::fs::remove_file(path)?;
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let opts = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Delete);
    let mut conn = SqliteConnection::connect_with(&opts).await?;
    let mut tx = conn.begin().await?;
    sqlx::raw_sql(SCHEMA_SQL).execute(&mut *tx).await?;
    for (k, v) in &data.meta {
        sqlx::query("INSERT INTO meta (key, value) VALUES (?, ?)")
            .bind(k)
            .bind(v)
            .execute(&mut *tx)
            .await?;
    }
    for p in &data.problems {
        sqlx::query(
            r#"INSERT INTO problems (id, number, "set", difficulty, title_en, title_es, teaches_en,
               teaches_es, tags, nfr, def, statement_en, statement_es, hints_en, hints_es,
               editorial_en, editorial_es, reference, ref_cost, ref_p95_ms, track,
               challenge_ratio, title_pt, teaches_pt, statement_pt, hints_pt, editorial_pt)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
               ?)"#,
        )
        .bind(&p.id)
        .bind(p.number)
        .bind(p.set)
        .bind(&p.difficulty)
        .bind(&p.title_en)
        .bind(&p.title_es)
        .bind(&p.teaches_en)
        .bind(&p.teaches_es)
        .bind(serde_json::to_string(&p.tags)?)
        .bind(&p.nfr)
        .bind(&p.def)
        .bind(&p.statement_en)
        .bind(&p.statement_es)
        .bind(serde_json::to_string(&p.hints_en)?)
        .bind(serde_json::to_string(&p.hints_es)?)
        .bind(&p.editorial_en)
        .bind(&p.editorial_es)
        .bind(&p.reference)
        .bind(p.ref_cost)
        .bind(p.ref_p95_ms)
        .bind(&p.track)
        .bind(p.challenge_ratio)
        .bind(&p.title_pt)
        .bind(&p.teaches_pt)
        .bind(&p.statement_pt)
        .bind(serde_json::to_string(&p.hints_pt)?)
        .bind(&p.editorial_pt)
        .execute(&mut *tx)
        .await?;
    }
    for s in &data.samples {
        sqlx::query("INSERT INTO samples (id, number, def, snapshots) VALUES (?, ?, ?, ?)")
            .bind(&s.id)
            .bind(s.number)
            .bind(&s.def)
            .bind(serde_json::to_string(&s.snapshots)?)
            .execute(&mut *tx)
            .await?;
    }
    for d in &data.decide {
        sqlx::query("INSERT INTO decide (id, def) VALUES (?, ?)")
            .bind(&d.id)
            .bind(&d.json)
            .execute(&mut *tx)
            .await?;
    }
    for g in &data.glossary {
        sqlx::query("INSERT INTO glossary (id, entry) VALUES (?, ?)")
            .bind(&g.id)
            .bind(&g.json)
            .execute(&mut *tx)
            .await?;
    }
    for d in &data.docs {
        sqlx::query("INSERT INTO docs (kind, id, json) VALUES (?, ?, ?)")
            .bind(&d.kind)
            .bind(&d.id)
            .bind(&d.json)
            .execute(&mut *tx)
            .await?;
    }
    for p in &data.patterns {
        sqlx::query(
            "INSERT INTO patterns (id, entry, md_en, md_es, template) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(&p.id)
        .bind(&p.entry)
        .bind(&p.md_en)
        .bind(&p.md_es)
        .bind(&p.template)
        .execute(&mut *tx)
        .await?;
    }
    for c in &data.concepts {
        sqlx::query("INSERT INTO concepts (kind, def) VALUES (?, ?)")
            .bind(&c.kind)
            .bind(&c.def)
            .execute(&mut *tx)
            .await?;
    }
    for g in &data.guide {
        sqlx::query("INSERT INTO guide (kind, entry, md_en, md_es) VALUES (?, ?, ?, ?)")
            .bind(&g.kind)
            .bind(&g.entry)
            .bind(&g.md_en)
            .bind(&g.md_es)
            .execute(&mut *tx)
            .await?;
    }
    sqlx::raw_sql(&format!("PRAGMA user_version = {CONTENT_SCHEMA}"))
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    sqlx::raw_sql("VACUUM").execute(&mut conn).await?;
    conn.close().await?;
    Ok(())
}

/// The shipped catalogue, opened read-only.
#[derive(Debug, Clone)]
pub struct ContentDb {
    pool: SqlitePool,
    /// The file's schema (`CONTENT_SCHEMA_MIN..=CONTENT_SCHEMA`).
    version: i64,
}

const PROBLEM_COLUMNS: &str = r#"id, number, "set", difficulty, title_en, title_es, teaches_en,
    teaches_es, tags, nfr, def, statement_en, statement_es, hints_en, hints_es, editorial_en,
    editorial_es, reference, ref_cost, ref_p95_ms, track, challenge_ratio"#;

/// The Portuguese columns, or empty stand-ins for a schema 3 file (ADR 0026).
fn pt_columns(version: i64) -> &'static str {
    if version >= 4 {
        "title_pt, teaches_pt, statement_pt, hints_pt, editorial_pt"
    } else {
        "'' AS title_pt, '' AS teaches_pt, '' AS statement_pt, '[]' AS hints_pt, '' AS editorial_pt"
    }
}

fn problem_row(r: &sqlx::sqlite::SqliteRow) -> Result<ProblemRow> {
    let json_list = |col: &str| -> Result<Vec<String>> {
        let s: String = r.try_get(col)?;
        Ok(serde_json::from_str(&s)?)
    };
    Ok(ProblemRow {
        id: r.try_get("id")?,
        number: r.try_get("number")?,
        set: r.try_get("set")?,
        difficulty: r.try_get("difficulty")?,
        title_en: r.try_get("title_en")?,
        title_es: r.try_get("title_es")?,
        teaches_en: r.try_get("teaches_en")?,
        teaches_es: r.try_get("teaches_es")?,
        tags: json_list("tags")?,
        nfr: r.try_get("nfr")?,
        def: r.try_get("def")?,
        statement_en: r.try_get("statement_en")?,
        statement_es: r.try_get("statement_es")?,
        hints_en: json_list("hints_en")?,
        hints_es: json_list("hints_es")?,
        editorial_en: r.try_get("editorial_en")?,
        editorial_es: r.try_get("editorial_es")?,
        reference: r.try_get("reference")?,
        ref_cost: r.try_get("ref_cost")?,
        ref_p95_ms: r.try_get("ref_p95_ms")?,
        track: r.try_get("track")?,
        challenge_ratio: r.try_get("challenge_ratio")?,
        title_pt: r.try_get("title_pt")?,
        teaches_pt: r.try_get("teaches_pt")?,
        statement_pt: r.try_get("statement_pt")?,
        hints_pt: json_list("hints_pt")?,
        editorial_pt: r.try_get("editorial_pt")?,
    })
}

impl ContentDb {
    pub async fn open(path: &Path) -> Result<ContentDb> {
        let opts = SqliteConnectOptions::new()
            .filename(path)
            .read_only(true)
            .immutable(true);
        let pool = SqlitePoolOptions::new()
            .max_connections(2)
            .connect_with(opts)
            .await?;
        let version: i64 = sqlx::query_scalar("PRAGMA user_version")
            .fetch_one(&pool)
            .await?;
        if version > CONTENT_SCHEMA {
            pool.close().await;
            return Err(StoreError::NewerSchema {
                found: version,
                supported: CONTENT_SCHEMA,
            });
        }
        if version < CONTENT_SCHEMA_MIN {
            pool.close().await;
            return Err(StoreError::Corrupt(format!(
                "content.db schema {version}, expected {CONTENT_SCHEMA_MIN} to {CONTENT_SCHEMA}"
            )));
        }
        Ok(ContentDb { pool, version })
    }

    pub async fn meta(&self, key: &str) -> Result<Option<String>> {
        Ok(sqlx::query_scalar("SELECT value FROM meta WHERE key = ?")
            .bind(key)
            .fetch_optional(&self.pool)
            .await?)
    }

    /// Every problem, in catalogue order: the core track, then AI, then data engineering;
    /// within a track by set, then number.
    pub async fn problems(&self) -> Result<Vec<ProblemRow>> {
        let rows = sqlx::query(&format!(
            r#"SELECT {PROBLEM_COLUMNS}, {} FROM problems ORDER BY
               CASE track WHEN 'core' THEN 0 WHEN 'ai' THEN 1 WHEN 'de' THEN 2 ELSE 3 END,
               "set", number"#,
            pt_columns(self.version)
        ))
        .fetch_all(&self.pool)
        .await?;
        rows.iter().map(problem_row).collect()
    }

    pub async fn problem(&self, id: &str) -> Result<Option<ProblemRow>> {
        let row = sqlx::query(&format!(
            "SELECT {PROBLEM_COLUMNS}, {} FROM problems WHERE id = ?",
            pt_columns(self.version)
        ))
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        row.as_ref().map(problem_row).transpose()
    }

    /// Every sample, in gallery order.
    pub async fn samples(&self) -> Result<Vec<SampleRow>> {
        let rows =
            sqlx::query("SELECT id, number, def, snapshots FROM samples ORDER BY number, id")
                .fetch_all(&self.pool)
                .await?;
        rows.iter().map(sample_row).collect()
    }

    pub async fn sample(&self, id: &str) -> Result<Option<SampleRow>> {
        let row = sqlx::query("SELECT id, number, def, snapshots FROM samples WHERE id = ?")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;
        row.as_ref().map(sample_row).transpose()
    }

    /// Every decision guide (JSON), by id.
    pub async fn decide(&self) -> Result<Vec<JsonRow>> {
        let rows = sqlx::query("SELECT id, def FROM decide ORDER BY id")
            .fetch_all(&self.pool)
            .await?;
        rows.iter()
            .map(|r| {
                Ok(JsonRow {
                    id: r.try_get("id")?,
                    json: r.try_get("def")?,
                })
            })
            .collect()
    }

    /// Every glossary term (JSON), by id.
    pub async fn glossary(&self) -> Result<Vec<JsonRow>> {
        let rows = sqlx::query("SELECT id, entry FROM glossary ORDER BY id")
            .fetch_all(&self.pool)
            .await?;
        rows.iter()
            .map(|r| {
                Ok(JsonRow {
                    id: r.try_get("id")?,
                    json: r.try_get("entry")?,
                })
            })
            .collect()
    }

    /// Every pattern (the caller orders them by the entry's number).
    pub async fn patterns(&self) -> Result<Vec<PatternRow>> {
        let rows =
            sqlx::query("SELECT id, entry, md_en, md_es, template FROM patterns ORDER BY id")
                .fetch_all(&self.pool)
                .await?;
        rows.iter()
            .map(|r| -> Result<PatternRow> {
                Ok(PatternRow {
                    id: r.try_get("id")?,
                    entry: r.try_get("entry")?,
                    md_en: r.try_get("md_en")?,
                    md_es: r.try_get("md_es")?,
                    template: r.try_get("template")?,
                })
            })
            .collect()
    }

    pub async fn concept(&self, kind: &str) -> Result<Option<ConceptRow>> {
        let row = sqlx::query("SELECT kind, def FROM concepts WHERE kind = ?")
            .bind(kind)
            .fetch_optional(&self.pool)
            .await?;
        row.map(|r| -> Result<ConceptRow> {
            Ok(ConceptRow {
                kind: r.try_get("kind")?,
                def: r.try_get("def")?,
            })
        })
        .transpose()
    }

    /// Every Guide entry, by kind.
    pub async fn guide(&self) -> Result<Vec<GuideRow>> {
        let rows = sqlx::query("SELECT kind, entry, md_en, md_es FROM guide ORDER BY kind")
            .fetch_all(&self.pool)
            .await?;
        rows.iter().map(guide_row).collect()
    }

    pub async fn guide_entry(&self, kind: &str) -> Result<Option<GuideRow>> {
        let row = sqlx::query("SELECT kind, entry, md_en, md_es FROM guide WHERE kind = ?")
            .bind(kind)
            .fetch_optional(&self.pool)
            .await?;
        row.as_ref().map(guide_row).transpose()
    }

    /// Every practice document of one kind, by id.
    pub async fn docs(&self, kind: &str) -> Result<Vec<DocRow>> {
        let rows = sqlx::query("SELECT kind, id, json FROM docs WHERE kind = ? ORDER BY id")
            .bind(kind)
            .fetch_all(&self.pool)
            .await?;
        rows.iter().map(doc_row).collect()
    }

    pub async fn doc(&self, kind: &str, id: &str) -> Result<Option<DocRow>> {
        let row = sqlx::query("SELECT kind, id, json FROM docs WHERE kind = ? AND id = ?")
            .bind(kind)
            .bind(id)
            .fetch_optional(&self.pool)
            .await?;
        row.as_ref().map(doc_row).transpose()
    }

    pub async fn close(&self) {
        self.pool.close().await;
    }
}

fn doc_row(r: &sqlx::sqlite::SqliteRow) -> Result<DocRow> {
    Ok(DocRow {
        kind: r.try_get("kind")?,
        id: r.try_get("id")?,
        json: r.try_get("json")?,
    })
}

fn guide_row(r: &sqlx::sqlite::SqliteRow) -> Result<GuideRow> {
    Ok(GuideRow {
        kind: r.try_get("kind")?,
        entry: r.try_get("entry")?,
        md_en: r.try_get("md_en")?,
        md_es: r.try_get("md_es")?,
    })
}

fn sample_row(r: &sqlx::sqlite::SqliteRow) -> Result<SampleRow> {
    let snapshots: String = r.try_get("snapshots")?;
    Ok(SampleRow {
        id: r.try_get("id")?,
        number: r.try_get("number")?,
        def: r.try_get("def")?,
        snapshots: serde_json::from_str(&snapshots)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::temp_dir;

    fn problem(id: &str, number: i64) -> ProblemRow {
        ProblemRow {
            id: id.into(),
            number,
            set: 1,
            difficulty: "easy".into(),
            title_en: format!("Title {number}"),
            title_es: format!("Título {number}"),
            title_pt: Default::default(),
            teaches_en: "Caching".into(),
            teaches_es: "Caché".into(),
            teaches_pt: Default::default(),
            tags: vec!["caching".into()],
            nfr: r#"{"peak_rps":1000}"#.into(),
            def: r#"{"id":"x"}"#.into(),
            statement_en: "# Statement\nñ".into(),
            statement_es: "# Enunciado".into(),
            statement_pt: Default::default(),
            hints_en: vec!["a".into(), "b".into(), "c".into()],
            hints_es: vec!["a".into(), "b".into(), "c".into()],
            hints_pt: Default::default(),
            editorial_en: "Editorial".into(),
            editorial_es: "Editorial".into(),
            editorial_pt: Default::default(),
            reference: "{}".into(),
            ref_cost: 1234.5,
            track: "core".into(),
            challenge_ratio: Some(0.5),
            ref_p95_ms: 42.5,
        }
    }

    fn guide(kind: &str) -> GuideRow {
        GuideRow {
            kind: kind.into(),
            entry: format!(r#"{{"kind":"{kind}"}}"#),
            md_en: "What it does.".into(),
            md_es: "Qué hace. ñ".into(),
        }
    }

    fn sample(id: &str, number: i64) -> SampleRow {
        SampleRow {
            id: id.into(),
            number,
            def: format!(r#"{{"id":"{id}"}}"#),
            snapshots: [("one.kbarch".to_string(), "{}".to_string())].into(),
        }
    }

    #[tokio::test]
    async fn content_round_trips_in_catalogue_order() {
        let path = temp_dir("content").join("content.db");
        let data = ContentData {
            meta: vec![("hash".into(), "abc".into())],
            problems: vec![problem("b", 2), problem("a", 1)],
            samples: vec![sample("s2", 2), sample("s1", 1)],
            guide: vec![guide("lb"), guide("cache")],
            concepts: vec![ConceptRow {
                kind: "cache".into(),
                def: "{}".into(),
            }],
            decide: vec![JsonRow {
                id: "sql-or-nosql".into(),
                json: "{}".into(),
            }],
            glossary: vec![JsonRow {
                id: "p95".into(),
                json: "{\"t\":1}".into(),
            }],
            patterns: vec![PatternRow {
                id: "cache-aside".into(),
                entry: "{}".into(),
                md_en: "How".into(),
                md_es: "Cómo".into(),
                template: "{}".into(),
            }],
            docs: vec![
                DocRow {
                    kind: "numbers".into(),
                    id: "sheet".into(),
                    json: "[1]".into(),
                },
                DocRow {
                    kind: "flaw".into(),
                    id: "b".into(),
                    json: "{\"b\":1}".into(),
                },
                DocRow {
                    kind: "flaw".into(),
                    id: "a".into(),
                    json: "{\"a\":1}".into(),
                },
            ],
        };
        write_content(&path, &data).await.unwrap();
        // Rewriting replaces the file.
        write_content(&path, &data).await.unwrap();
        let db = ContentDb::open(&path).await.unwrap();
        assert_eq!(db.meta("hash").await.unwrap().as_deref(), Some("abc"));
        let all = db.problems().await.unwrap();
        assert_eq!(
            all.iter().map(|p| p.id.as_str()).collect::<Vec<_>>(),
            ["a", "b"]
        );
        assert_eq!(db.problem("b").await.unwrap(), Some(problem("b", 2)));
        assert_eq!(db.problem("zzz").await.unwrap(), None);
        let samples = db.samples().await.unwrap();
        assert_eq!(
            samples.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(),
            ["s1", "s2"]
        );
        assert_eq!(db.sample("s2").await.unwrap(), Some(sample("s2", 2)));
        assert_eq!(db.sample("nope").await.unwrap(), None);
        let g = db.guide().await.unwrap();
        assert_eq!(
            g.iter().map(|x| x.kind.as_str()).collect::<Vec<_>>(),
            ["cache", "lb"]
        );
        assert_eq!(db.guide_entry("lb").await.unwrap(), Some(guide("lb")));
        assert_eq!(db.guide_entry("nope").await.unwrap(), None);
        assert_eq!(db.concept("cache").await.unwrap().unwrap().def, "{}");
        assert_eq!(db.concept("lb").await.unwrap(), None);
        assert_eq!(db.patterns().await.unwrap()[0].md_es, "Cómo");
        assert_eq!(db.decide().await.unwrap()[0].id, "sql-or-nosql");
        assert_eq!(db.glossary().await.unwrap()[0].json, "{\"t\":1}");
        let flaws = db.docs("flaw").await.unwrap();
        assert_eq!(
            flaws.iter().map(|d| d.id.as_str()).collect::<Vec<_>>(),
            ["a", "b"]
        );
        assert_eq!(
            db.doc("numbers", "sheet").await.unwrap().unwrap().json,
            "[1]"
        );
        assert_eq!(db.doc("numbers", "nope").await.unwrap(), None);
        assert!(db.docs("path").await.unwrap().is_empty());
        db.close().await;
    }

    #[tokio::test]
    async fn a_newer_schema_is_refused() {
        let path = temp_dir("content-newer").join("content.db");
        write_content(&path, &ContentData::default()).await.unwrap();
        {
            let opts = SqliteConnectOptions::new().filename(&path);
            let mut conn = SqliteConnection::connect_with(&opts).await.unwrap();
            sqlx::raw_sql(&format!("PRAGMA user_version = {}", CONTENT_SCHEMA + 1))
                .execute(&mut conn)
                .await
                .unwrap();
            conn.close().await.unwrap();
        }
        assert!(matches!(
            ContentDb::open(&path).await.unwrap_err(),
            StoreError::NewerSchema { found, .. } if found == CONTENT_SCHEMA + 1
        ));
    }
    fn problem_pt(id: &str, number: i64) -> ProblemRow {
        ProblemRow {
            title_pt: format!("Título {number} (pt)"),
            teaches_pt: "Cache".into(),
            statement_pt: "# Enunciado (pt)".into(),
            hints_pt: vec!["um".into(), "dois".into(), "três".into()],
            editorial_pt: "Solução comentada".into(),
            ..problem(id, number)
        }
    }

    /// ADR 0026: the Portuguese columns round-trip, and a schema 3 file (an older pack, without
    /// them) still opens, reading them as empty (the app then shows the English).
    #[tokio::test]
    async fn portuguese_round_trips_and_schema_3_reads_without_it() {
        let path = temp_dir("content-pt").join("content.db");
        let data = ContentData {
            problems: vec![problem_pt("a", 1)],
            ..ContentData::default()
        };
        write_content(&path, &data).await.unwrap();
        let db = ContentDb::open(&path).await.unwrap();
        assert_eq!(db.problem("a").await.unwrap(), Some(problem_pt("a", 1)));
        db.close().await;
        {
            let opts = SqliteConnectOptions::new().filename(&path);
            let mut conn = SqliteConnection::connect_with(&opts).await.unwrap();
            for col in [
                "title_pt",
                "teaches_pt",
                "statement_pt",
                "hints_pt",
                "editorial_pt",
            ] {
                sqlx::raw_sql(&format!("ALTER TABLE problems DROP COLUMN {col}"))
                    .execute(&mut conn)
                    .await
                    .unwrap();
            }
            sqlx::raw_sql("PRAGMA user_version = 3")
                .execute(&mut conn)
                .await
                .unwrap();
            conn.close().await.unwrap();
        }
        let db = ContentDb::open(&path).await.unwrap();
        assert_eq!(db.problem("a").await.unwrap(), Some(problem("a", 1)));
        assert_eq!(db.problems().await.unwrap(), vec![problem("a", 1)]);
        db.close().await;
    }

    #[tokio::test]
    async fn an_older_schema_than_3_is_refused() {
        let path = temp_dir("content-older").join("content.db");
        write_content(&path, &ContentData::default()).await.unwrap();
        {
            let opts = SqliteConnectOptions::new().filename(&path);
            let mut conn = SqliteConnection::connect_with(&opts).await.unwrap();
            sqlx::raw_sql(&format!("PRAGMA user_version = {}", CONTENT_SCHEMA_MIN - 1))
                .execute(&mut conn)
                .await
                .unwrap();
            conn.close().await.unwrap();
        }
        assert!(ContentDb::open(&path).await.is_err());
    }
}
