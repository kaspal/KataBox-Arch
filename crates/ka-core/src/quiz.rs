//! Quick-check quizzes (M5.5): three questions at the end of every Guide entry and pattern,
//! written as `[[quiz]]` in `entry.toml` / `pattern.toml`. Each has one correct option and
//! an explanation. Missed questions return in a spaced review queue (ADR 0010).

use serde::{Deserialize, Serialize};

/// One question as written in content.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct QuizQuestion {
    pub q: String,
    pub q_es: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub q_pt: Option<String>,
    /// Three or four options; `answer` is the index of the right one.
    pub options: Vec<String>,
    pub options_es: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub options_pt: Vec<String>,
    pub answer: u32,
    /// Why the answer is right (shown after answering).
    pub why: String,
    pub why_es: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub why_pt: Option<String>,
}

/// Questions per Guide entry and per pattern.
pub const QUIZ_LEN: usize = 3;

/// Questions at the end of a lesson (a sample; I1).
pub const LESSON_QUIZ_LEN: usize = 2;

/// Questions of a lesson (ADR 0040), and of a module's quick check.
pub const LESSON_LEN: usize = 4;
pub const CHECK_LEN: usize = 8;

/// How many questions a page of this kind has (`guide`, `pattern`, `sample`, `lesson`, `check`).
pub fn quiz_len(kind: &str) -> Option<usize> {
    match kind {
        "guide" | "pattern" => Some(QUIZ_LEN),
        "sample" => Some(LESSON_QUIZ_LEN),
        // N2: a numbers flashcard is one question per cheat-sheet figure.
        "number" => Some(1),
        "lesson" => Some(LESSON_LEN),
        "check" => Some(CHECK_LEN),
        _ => None,
    }
}

/// A question as the UI gets it before answering: no answer, no explanation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct QuizItem {
    /// `guide:<kind>:<n>` or `pattern:<id>:<n>` (n = 1..=3).
    pub id: String,
    pub q: String,
    pub q_es: String,
    pub options: Vec<String>,
    pub options_es: Vec<String>,
    /// I4: Brazilian Portuguese, when the content has it.
    pub q_pt: Option<String>,
    pub options_pt: Vec<String>,
}

/// What answering returns.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct QuizResult {
    pub correct: bool,
    pub answer: u32,
    pub why: String,
    pub why_es: String,
    pub why_pt: Option<String>,
    /// When the question comes back for review (`YYYY-MM-DD`); None if it won't.
    pub due_on: Option<String>,
}

/// The id of question `n` (1-based) of a page (`guide:<kind>` or `pattern:<id>`).
pub fn question_id(page: &str, n: usize) -> String {
    format!("{page}:{n}")
}

/// The page and 1-based number of a question id.
pub fn split_question_id(id: &str) -> Option<(&str, usize)> {
    let (page, n) = id.rsplit_once(':')?;
    let n: usize = n.parse().ok()?;
    let (kind, target) = page.split_once(':')?;
    let len = quiz_len(kind)?;
    (!target.is_empty() && (1..=len).contains(&n)).then_some((page, n))
}

/// Problems with a page's questions (empty when they are sound).
pub fn check(questions: &[QuizQuestion]) -> Vec<String> {
    check_len(questions, QUIZ_LEN)
}

/// `check` for a page that has `len` questions.
pub fn check_len(questions: &[QuizQuestion], len: usize) -> Vec<String> {
    let mut out = Vec::new();
    if questions.len() != len {
        out.push(format!(
            "needs exactly {len} quiz questions, has {}",
            questions.len()
        ));
    }
    for (i, q) in questions.iter().enumerate() {
        let n = i + 1;
        if q.q.trim().is_empty() || q.q_es.trim().is_empty() {
            out.push(format!("question {n}: empty text"));
        }
        if q.why.trim().is_empty() || q.why_es.trim().is_empty() {
            out.push(format!("question {n}: no explanation"));
        }
        if !(3..=4).contains(&q.options.len()) {
            out.push(format!("question {n}: needs 3 or 4 options"));
        }
        if q.options.len() != q.options_es.len()
            || (!q.options_pt.is_empty() && q.options_pt.len() != q.options.len())
        {
            out.push(format!("question {n}: options differ between languages"));
        }
        if q.answer as usize >= q.options.len() {
            out.push(format!("question {n}: the answer isn't among the options"));
        }
        for (lang, opts) in [("en", &q.options), ("es", &q.options_es)] {
            let mut seen: Vec<String> = Vec::new();
            for o in opts {
                let norm = o.trim().to_lowercase();
                if norm.is_empty() {
                    out.push(format!("question {n}: an empty option ({lang})"));
                } else if seen.contains(&norm) {
                    out.push(format!("question {n}: a repeated option ({lang})"));
                }
                seen.push(norm);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn q(options: &[&str], answer: u32) -> QuizQuestion {
        QuizQuestion {
            q: "Q?".into(),
            q_es: "¿P?".into(),
            options: options.iter().map(|s| (*s).to_owned()).collect(),
            options_es: options.iter().map(|s| format!("{s} es")).collect(),
            answer,
            why: "Because.".into(),
            why_es: "Porque.".into(),
            q_pt: None,
            options_pt: Vec::new(),
            why_pt: None,
        }
    }

    #[test]
    fn questions_are_checked() {
        let good = q(&["a", "b", "c"], 2);
        assert!(check(&[good.clone(), good.clone(), good.clone()]).is_empty());
        let issues = check(&[q(&["a", "b", "c"], 3), q(&["a", "A", "c"], 0)]);
        let text = issues.join("\n");
        assert!(text.contains("exactly 3"), "{text}");
        assert!(text.contains("isn't among the options"), "{text}");
        assert!(text.contains("repeated option (en)"), "{text}");
        let two = q(&["a", "b"], 0);
        assert!(
            check(&[two.clone(), two.clone(), two])
                .join("")
                .contains("3 or 4")
        );
    }

    #[test]
    fn question_ids_round_trip() {
        assert_eq!(question_id("guide:cache", 2), "guide:cache:2");
        assert_eq!(split_question_id("guide:cache:2"), Some(("guide:cache", 2)));
        assert_eq!(
            split_question_id("pattern:cache-aside:3"),
            Some(("pattern:cache-aside", 3))
        );
        assert_eq!(split_question_id("guide:cache:4"), None);
        assert_eq!(split_question_id("problem:x:1"), None);
        assert_eq!(split_question_id("nope"), None);
    }
}
