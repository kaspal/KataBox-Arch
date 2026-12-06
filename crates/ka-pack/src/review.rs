//! The AI review prompts in `content/review/` (A9, plan §2.7): every prompt this build expects is
//! there, declares its feature and version on its first line, and uses only known placeholders.
//! Nothing here calls a provider.

use std::path::Path;

use crate::Issue;

/// Checks `content/review/`. An extra file there is an issue too, so a renamed prompt can't be
/// left behind unnoticed.
pub fn check_prompts(content: &Path) -> Vec<Issue> {
    let dir = content.join("review");
    let issue = |path: String, message: String| Issue { path, message };
    let mut out = Vec::new();
    let expected = ka_review::prompts::expected();
    for (file, _, _) in expected {
        let path = dir.join(file);
        match std::fs::read_to_string(&path) {
            Ok(text) => {
                if let Err(e) = ka_review::prompts::check(file, &text) {
                    out.push(issue(format!("review/{file}"), e));
                }
            }
            Err(e) => out.push(issue(format!("review/{file}"), format!("can't read: {e}"))),
        }
    }
    if let Ok(entries) = std::fs::read_dir(&dir) {
        let mut extra: Vec<String> = entries
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| !expected.iter().any(|(f, _, _)| f == n))
            .collect();
        extra.sort();
        for n in extra {
            out.push(issue(
                format!("review/{n}"),
                "not a prompt this build knows".into(),
            ));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn content() -> std::path::PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content")
    }

    #[test]
    fn the_shipped_prompts_pass() {
        assert_eq!(check_prompts(&content()), Vec::new());
    }

    #[test]
    fn a_wrong_header_a_missing_file_and_an_extra_file_are_issues() {
        let dir = std::env::temp_dir().join(format!("ka-pack-review-{}", std::process::id()));
        let review = dir.join("review");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&review).unwrap();
        for (file, _, _) in ka_review::prompts::expected() {
            std::fs::copy(content().join("review").join(file), review.join(file)).unwrap();
        }
        std::fs::write(
            review.join("review.v1.md"),
            "<!-- ka-review prompt: explain v1 -->\n{{schema}} {{lang_name}}",
        )
        .unwrap();
        std::fs::remove_file(review.join("debrief.v1.md")).unwrap();
        std::fs::write(review.join("notes.md"), "x").unwrap();
        let issues = check_prompts(&dir);
        let paths: Vec<&str> = issues.iter().map(|i| i.path.as_str()).collect();
        assert_eq!(
            paths,
            [
                "review/review.v1.md",
                "review/debrief.v1.md",
                "review/notes.md"
            ]
        );
        assert!(issues[0].message.contains("expected review v1"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
