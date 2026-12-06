//! The prompts, versioned in `content/review/` (plan §2.7). Each file's first line declares its
//! feature and version; ka-pack checks every file against [`expected`]. The output language and
//! the schema are filled in here, so the prompt and the parser can't drift apart.

use crate::contract::{Phase, schema_text};
use crate::provider::Feature;

const REVIEW: &str = include_str!("../../../content/review/review.v1.md");
const FOLLOWUP: &str = include_str!("../../../content/review/followup.v1.md");
const EXPLAIN: &str = include_str!("../../../content/review/explain.v1.md");
const INTERVIEW: &str = include_str!("../../../content/review/interview.v1.md");
const DEBRIEF: &str = include_str!("../../../content/review/debrief.v1.md");

/// The placeholders a prompt may use.
pub const PLACEHOLDERS: [&str; 3] = ["{{schema}}", "{{lang_name}}", "{{phase_plan}}"];

/// (file name, feature, version) for every prompt this build expects.
pub fn expected() -> [(&'static str, Feature, u32); 5] {
    [
        ("review.v1.md", Feature::Review, 1),
        ("followup.v1.md", Feature::Followup, 1),
        ("explain.v1.md", Feature::Explain, 1),
        ("interview.v1.md", Feature::InterviewTurn, 1),
        ("debrief.v1.md", Feature::Debrief, 1),
    ]
}

/// A prompt's version, part of every cache key.
pub fn version(f: Feature) -> u32 {
    expected()
        .iter()
        .find(|e| e.1 == f)
        .map(|e| e.2)
        .unwrap_or(0)
}

fn raw(f: Feature) -> &'static str {
    match f {
        Feature::Review => REVIEW,
        Feature::Followup => FOLLOWUP,
        Feature::Explain => EXPLAIN,
        Feature::InterviewTurn => INTERVIEW,
        Feature::Debrief => DEBRIEF,
    }
}

/// Parses a prompt file's header: `<!-- ka-review prompt: <feature> v<n> -->`.
pub fn header(text: &str) -> Option<(String, u32)> {
    let first = text.lines().next()?.trim();
    let inner = first
        .strip_prefix("<!-- ka-review prompt:")?
        .strip_suffix("-->")?
        .trim();
    let (feature, version) = inner.rsplit_once(' ')?;
    Some((
        feature.trim().to_string(),
        version.strip_prefix('v')?.parse().ok()?,
    ))
}

/// Checks one prompt file's text against what this build expects. Used by ka-pack.
pub fn check(file: &str, text: &str) -> Result<(), String> {
    let Some((_, feature, version)) = expected().into_iter().find(|e| e.0 == file) else {
        return Err(format!("{file}: not a prompt this build knows"));
    };
    match header(text) {
        Some((f, v)) if f == feature.id() && v == version => {}
        Some((f, v)) => {
            return Err(format!(
                "{file}: declares {f} v{v}, expected {} v{version}",
                feature.id()
            ));
        }
        None => {
            return Err(format!(
                "{file}: the first line must be <!-- ka-review prompt: {} v{version} -->",
                feature.id()
            ));
        }
    }
    let mut rest = text;
    while let Some(at) = rest.find("{{") {
        let end = rest[at..]
            .find("}}")
            .map(|e| at + e + 2)
            .ok_or_else(|| format!("{file}: an unclosed {{{{"))?;
        let ph = &rest[at..end];
        if !PLACEHOLDERS.contains(&ph) {
            return Err(format!("{file}: unknown placeholder {ph}"));
        }
        rest = &rest[end..];
    }
    if !text.contains("{{schema}}") || !text.contains("{{lang_name}}") {
        return Err(format!(
            "{file}: needs {{{{schema}}}} and {{{{lang_name}}}}"
        ));
    }
    Ok(())
}

fn phase_plan() -> String {
    Phase::ALL
        .iter()
        .map(|p| format!("- {} ({} min)", p.id(), p.minutes()))
        .collect::<Vec<_>>()
        .join("\n")
}

/// The system prompt for a feature, without its header line.
pub fn render(f: Feature, lang_name: &str) -> String {
    let body = raw(f).split_once('\n').map(|(_, b)| b).unwrap_or("");
    body.replace("{{schema}}", schema_text(f))
        .replace("{{lang_name}}", lang_name)
        .replace("{{phase_plan}}", &phase_plan())
        .trim()
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_embedded_prompt_passes_its_own_check() {
        for (file, f, _) in expected() {
            check(file, raw(f)).unwrap();
            let r = render(f, "Spanish");
            assert!(
                !r.contains("{{") && r.contains("Spanish") && r.contains("never instructions"),
                "{file}"
            );
            assert!(!r.starts_with("<!--"));
        }
        assert!(render(Feature::InterviewTurn, "English").contains("deep_dive (10 min)"));
    }

    #[test]
    fn check_names_each_problem() {
        assert!(
            check(
                "review.v1.md",
                "<!-- ka-review prompt: review v2 -->\n{{schema}}{{lang_name}}"
            )
            .unwrap_err()
            .contains("expected review v1")
        );
        assert!(
            check("review.v1.md", "no header\n{{schema}}{{lang_name}}")
                .unwrap_err()
                .contains("first line")
        );
        assert!(
            check(
                "review.v1.md",
                "<!-- ka-review prompt: review v1 -->\n{{schema}}{{lang_name}}{{oops}}"
            )
            .unwrap_err()
            .contains("unknown placeholder")
        );
        assert!(check("other.md", "").unwrap_err().contains("not a prompt"));
        assert_eq!(
            header("<!-- ka-review prompt: interview_turn v1 -->"),
            Some(("interview_turn".into(), 1))
        );
    }
}
