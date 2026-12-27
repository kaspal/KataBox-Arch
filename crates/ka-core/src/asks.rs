//! What a reviewer would ask about a problem (1.1, ADR 0041): `review.toml` beside the
//! problem's other files. Two or more questions, each with its answer, about what the tests
//! don't show. A problem from a pack may bring its own.

use serde::{Deserialize, Serialize};

use crate::registry::ComponentKind;

/// One question in one language. Plain text, no Markdown.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct AskWords {
    /// The question itself.
    pub ask: String,
    /// Its short name, over the picture.
    pub name: String,
    /// One line about the picture.
    pub line: String,
    /// Two to four sentences. Never leaves Rust before the problem is solved.
    pub answer: String,
}

/// How a label looks: fine, trouble, or a plain remark.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum AskTone {
    Good,
    Bad,
    Note,
}

/// A few words at a part of the picture, shown with the answer. It points at a kind of part, or
/// at a card by its id (a problem that starts from a design). A design without it shows no label.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct AskLabel {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<ComponentKind>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    pub tone: AskTone,
    pub en: String,
    pub es: String,
    pub pt: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AskQuestion {
    /// Kebab-case, unique within the problem. Answers are remembered under it: never reuse one.
    pub id: String,
    pub en: AskWords,
    pub es: AskWords,
    pub pt: AskWords,
    #[serde(default, rename = "label", skip_serializing_if = "Vec::is_empty")]
    pub labels: Vec<AskLabel>,
}

/// `review.toml`, also its row in `content.db` (`docs`, kind `review`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AskFile {
    #[serde(rename = "question")]
    pub questions: Vec<AskQuestion>,
}

/// The longest texts, in characters. They have to fit beside the picture in a small window.
pub const MAX_ASK: usize = 150;
pub const MAX_NAME: usize = 36;
pub const MAX_LINE: usize = 130;
pub const MAX_ANSWER: usize = 460;
pub const MAX_LABEL: usize = 26;
pub const MIN_QUESTIONS: usize = 2;
pub const MAX_QUESTIONS: usize = 6;

/// How many sentences a text has: runs of `.`, `!` or `?` before a space or the end. A dot
/// inside a number (`99.9`) ends nothing.
fn sentences(s: &str) -> usize {
    let c: Vec<char> = s.trim().chars().collect();
    c.iter()
        .enumerate()
        .filter(|(i, ch)| {
            matches!(ch, '.' | '!' | '?')
                && c.get(i + 1)
                    .is_none_or(|n| n.is_whitespace() || matches!(n, '"' | '”' | '»' | ')'))
        })
        .count()
}

impl AskFile {
    /// Everything wrong with the file, in words for its author.
    pub fn issues(&self) -> Vec<String> {
        let mut out = Vec::new();
        if !(MIN_QUESTIONS..=MAX_QUESTIONS).contains(&self.questions.len()) {
            out.push(format!(
                "{} question(s); {MIN_QUESTIONS} to {MAX_QUESTIONS} expected",
                self.questions.len()
            ));
        }
        let mut ids = std::collections::BTreeSet::new();
        for q in &self.questions {
            let mut bad = |m: String| out.push(format!("`{}`: {m}", q.id));
            let kebab = !q.id.is_empty()
                && q.id.len() <= 48
                && q.id
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
            if !kebab || !ids.insert(q.id.as_str()) {
                bad("ids are kebab-case, unique, at most 48 letters".into());
            }
            for (lang, w) in [("en", &q.en), ("es", &q.es), ("pt", &q.pt)] {
                for (what, text, max) in [
                    ("ask", &w.ask, MAX_ASK),
                    ("name", &w.name, MAX_NAME),
                    ("line", &w.line, MAX_LINE),
                    ("answer", &w.answer, MAX_ANSWER),
                ] {
                    if let Some(m) = plain(text, max) {
                        bad(format!("{lang}.{what}: {m}"));
                    }
                }
                if !w.ask.trim_end().ends_with('?') {
                    bad(format!("{lang}.ask: not a question"));
                }
                let n = sentences(&w.answer);
                if !(2..=4).contains(&n) {
                    bad(format!(
                        "{lang}.answer: {n} sentence(s); two to four expected"
                    ));
                }
            }
            if q.labels.is_empty() || q.labels.len() > 3 {
                bad("one to three labels expected".into());
            }
            for l in &q.labels {
                if l.kind.is_some() == l.id.is_some() {
                    bad("a label points at a `kind` or at an `id`".into());
                }
                for (lang, t) in [("en", &l.en), ("es", &l.es), ("pt", &l.pt)] {
                    if let Some(m) = plain(t, MAX_LABEL) {
                        bad(format!("label {lang}: {m}"));
                    }
                }
            }
        }
        out
    }
}

/// Why `text` isn't plain, short text.
fn plain(text: &str, max: usize) -> Option<String> {
    let n = text.chars().count();
    if text.trim().is_empty() {
        return Some("empty".into());
    }
    if text.trim() != text {
        return Some("space at an end".into());
    }
    if n > max {
        return Some(format!("{n} characters; at most {max}"));
    }
    if text.chars().any(char::is_control) || text.contains(['<', '>', '`', '*', '[', ']']) {
        return Some("plain text only: no Markdown, no line breaks".into());
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    const GOOD: &str = r#"
[[question]]
id = "same-code"
en = { ask = "Two people get the same code. What happens?", name = "Twice", line = "Both at once.", answer = "The database refuses the second. The server tries again with 99.9 in mind." }
es = { ask = "¿Qué pasa?", name = "Dos", line = "A la vez.", answer = "Uno. Dos." }
pt = { ask = "O que acontece?", name = "Dois", line = "Ao mesmo tempo.", answer = "Um. Dois." }
[[question.label]]
kind = "sql"
tone = "good"
en = "refuses the copy"
es = "rechaza la copia"
pt = "recusa a cópia"
[[question]]
id = "other"
en = { ask = "And then?", name = "Then", line = "After.", answer = "One. Two! Three? Four." }
es = { ask = "¿Y luego?", name = "Luego", line = "Después.", answer = "Uno. Dos." }
pt = { ask = "E depois?", name = "Depois", line = "Depois.", answer = "Um. Dois." }
label = [{ id = "db", tone = "note", en = "a", es = "b", pt = "c" }]
"#;

    #[test]
    fn a_good_file_has_no_issues_and_reads_back() {
        let f: AskFile = toml::from_str(GOOD).unwrap();
        assert_eq!(f.issues(), Vec::<String>::new());
        let json = serde_json::to_string(&f).unwrap();
        assert_eq!(serde_json::from_str::<AskFile>(&json).unwrap(), f);
    }

    #[test]
    fn what_is_wrong_is_said() {
        let issue = |from: &str, to: &str| {
            assert!(GOOD.contains(from), "{from}");
            let f: AskFile = toml::from_str(&GOOD.replacen(from, to, 1)).unwrap();
            f.issues().join("\n")
        };
        assert!(issue("\"other\"", "\"same-code\"").contains("unique"));
        assert!(issue("What happens?", "Nothing.").contains("not a question"));
        assert!(issue("Uno. Dos.", "Uno.").contains("1 sentence(s)"));
        assert!(issue("Three?", "Three? More.").contains("5 sentence(s)"));
        assert!(issue("Both at once.", "**Both**").contains("plain text only"));
        assert!(issue("kind = \"sql\"", "kind = \"sql\"\nid = \"db\"").contains("points at"));
        assert!(issue("recusa a cópia", "").contains("label pt: empty"));
        assert!(issue("Twice", &"x".repeat(40)).contains("at most 36"));
        let one = GOOD.split("[[question]]\nid = \"other\"").next().unwrap();
        let f: AskFile = toml::from_str(one).unwrap();
        assert!(f.issues()[0].contains("1 question(s)"));
        // Readers are strict.
        let more = GOOD.replacen("id = \"other\"", "id = \"other\"\nextra = 1", 1);
        assert!(toml::from_str::<AskFile>(&more).is_err());
    }
}
