//! F6 (ADR 0032): `katabox-arch://` links. The installers register the scheme for the current
//! user; Windows starts the app with the link as an argument, or hands it to the running app
//! (single instance). Exactly two shapes open anything: `katabox-arch://problem/<id>` and
//! `katabox-arch://lesson/<id>`, with `<id>` a slug (lowercase letters, digits, single dashes,
//! at most 64). Anything else (a query, a fragment, a trailing slash, another host, a twist id,
//! percent-escapes) is ignored, so a web page can do no more than open a page of the app.

use serde::Serialize;

use ka_core::lesson::valid_slug;

/// The URL scheme, without `://`.
pub const SCHEME: &str = "katabox-arch";

/// A page a link opens.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", content = "id", rename_all = "snake_case")]
pub enum AppLink {
    /// A built-in or pack problem, by id.
    Problem(String),
    /// A lesson (a sample), by id.
    Lesson(String),
}

/// Read a link. The scheme matches in any case (browsers lowercase it); the rest is exact.
pub fn parse_link(s: &str) -> Option<AppLink> {
    let (scheme, rest) = s.split_once("://")?;
    if !scheme.eq_ignore_ascii_case(SCHEME) {
        return None;
    }
    let (host, id) = rest.split_once('/')?;
    if !valid_slug(id) {
        return None;
    }
    match host {
        "problem" => Some(AppLink::Problem(id.to_owned())),
        "lesson" => Some(AppLink::Lesson(id.to_owned())),
        _ => None,
    }
}

/// The link among a command line's arguments (the program name left out): Windows passes it as
/// one argument. Only an argument that starts with the scheme counts, and only the first such.
pub fn link_in_args<I, S>(args: I) -> Option<AppLink>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let prefix = format!("{SCHEME}:");
    args.into_iter()
        .find(|a| {
            a.as_ref()
                .get(..prefix.len())
                .is_some_and(|p| p.eq_ignore_ascii_case(&prefix))
        })
        .and_then(|a| parse_link(a.as_ref()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exactly_two_shapes_open_a_page() {
        let p = |s: &str| parse_link(s);
        assert_eq!(
            p("katabox-arch://problem/url-shortener"),
            Some(AppLink::Problem("url-shortener".into()))
        );
        assert_eq!(
            p("katabox-arch://lesson/hello-traffic"),
            Some(AppLink::Lesson("hello-traffic".into()))
        );
        assert_eq!(
            p("KATABOX-ARCH://problem/pastebin"),
            Some(AppLink::Problem("pastebin".into()))
        );
        for bad in [
            "katabox-arch://problem/",
            "katabox-arch://problem/url-shortener/",
            "katabox-arch://problem/url-shortener?x=1",
            "katabox-arch://problem/url-shortener#a",
            "katabox-arch://problem/pastebin~viral",
            "katabox-arch://problem/Url-Shortener",
            "katabox-arch://problem/url%2Dshortener",
            "katabox-arch://problem/../settings",
            "katabox-arch://problem/a/b",
            "katabox-arch://Problem/url-shortener",
            "katabox-arch://settings/x",
            "katabox-arch://sandbox",
            "katabox-arch:problem/url-shortener",
            "katabox-arch:///problem/url-shortener",
            "katabox-archx://problem/url-shortener",
            "https://problem/url-shortener",
            "katabox-arch://problem/-a",
            "katabox-arch://problem/a--b",
            "",
        ] {
            assert_eq!(p(bad), None, "{bad}");
        }
        let long = format!("katabox-arch://lesson/{}", "a".repeat(65));
        assert_eq!(p(&long), None);
    }

    #[test]
    fn the_link_is_found_among_the_arguments() {
        assert_eq!(
            link_in_args(["--flag", "katabox-arch://lesson/hello-traffic"]),
            Some(AppLink::Lesson("hello-traffic".into()))
        );
        assert_eq!(link_in_args([r"C:\design.kbarch"]), None);
        assert_eq!(link_in_args(Vec::<String>::new()), None);
        // Only the first link-shaped argument counts, even when it doesn't read.
        assert_eq!(
            link_in_args(["katabox-arch://bad", "katabox-arch://problem/pastebin"]),
            None
        );
    }
}
